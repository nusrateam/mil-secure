from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Literal

from sqlalchemy.orm import Session

from app.models.document import Document
from app.models.user import User
from app.services.audit_service import get_active_policy_version, record_audit_event

CLASSIFICATION_NAMES = {
    1: "OCHIQ",
    2: "XIZMAT UCHUN",
    3: "MAXFIY",
    4: "O‘TA MAXFIY",
}

VALID_LEVELS = {1, 2, 3, 4}
READ_ACTIONS = {"READ"}
WRITE_ACTIONS = {"WRITE", "UPDATE", "CREATE", "DELETE"}


@dataclass(frozen=True)
class MACDecision:
    decision: Literal["ALLOW", "DENY"]
    allowed: bool
    action: str
    rule_evaluated: str
    reason: str
    subject_id: int
    subject_username: str
    subject_full_name: str
    subject_clearance: int
    object_id: int | None
    object_title: str | None
    object_classification: int
    policy_version: str
    timestamp: datetime
    audit_id: int | None = None


def evaluate_mac_policy(
    db: Session,
    *,
    subject: User,
    action: str,
    target_classification: int,
    document: Document | None = None,
    record_audit: bool = True,
    audit_action: str | None = None,
    request_id: str | None = None,
    ip_address: str | None = None,
    actor_override: User | None = None,
) -> MACDecision:
    """
    Centralized Bell-LaPadula Mandatory Access Control (MAC) policy engine.

    Enforces:
    1. No Read Up (Simple Security Property): READ allowed iff subject.clearance_level >= object.classification_level.
    2. No Write Down (*-Property): WRITE/UPDATE/CREATE/DELETE allowed iff subject.clearance_level <= object.classification_level.
    3. Deny by default for inactive users, unknown actions, or invalid classification levels.
    4. Administrator roles never bypass MAC confidentiality rules.
    """
    normalized_action = action.strip().upper()
    policy_version = get_active_policy_version(db)
    now = datetime.now(timezone.utc)

    obj_id = document.id if document else None
    obj_title = document.title if document else None

    decision: Literal["ALLOW", "DENY"] = "DENY"
    rule_evaluated = "Default Deny"
    reason = "Rad etildi: standart rad etish siyosati."

    if not subject.is_active:
        rule_evaluated = "Subject Status Check"
        reason = "Rad etildi: foydalanuvchi hisobi faol emas."
    elif subject.clearance_level not in VALID_LEVELS or target_classification not in VALID_LEVELS:
        rule_evaluated = "Classification Validation"
        reason = "Rad etildi: tasniflash yoki ruxsat darajasi noto‘g‘ri (1–4 oralig‘ida bo‘lishi shart)."
    elif normalized_action in READ_ACTIONS:
        rule_evaluated = "No Read Up"
        if subject.clearance_level >= target_classification:
            decision = "ALLOW"
            reason = (
                f"Ruxsat berildi: foydalanuvchining ruxsat darajasi ({subject.clearance_level} — "
                f"{CLASSIFICATION_NAMES[subject.clearance_level]}) hujjat tasniflash darajasidan "
                f"({target_classification} — {CLASSIFICATION_NAMES[target_classification]}) past emas."
            )
        else:
            decision = "DENY"
            reason = (
                f"Rad etildi: No Read Up qoidasi buzildi. Foydalanuvchi ruxsat darajasi "
                f"({subject.clearance_level} — {CLASSIFICATION_NAMES[subject.clearance_level]}) hujjat "
                f"tasniflash darajasidan ({target_classification} — {CLASSIFICATION_NAMES[target_classification]}) past."
            )
    elif normalized_action in WRITE_ACTIONS:
        rule_evaluated = "No Write Down"
        if subject.clearance_level <= target_classification:
            decision = "ALLOW"
            reason = (
                f"Ruxsat berildi: foydalanuvchining ruxsat darajasi ({subject.clearance_level} — "
                f"{CLASSIFICATION_NAMES[subject.clearance_level]}) hujjat tasniflash darajasidan "
                f"({target_classification} — {CLASSIFICATION_NAMES[target_classification]}) yuqori emas (No Write Down qoidasiga mos)."
            )
        else:
            decision = "DENY"
            reason = (
                f"Rad etildi: No Write Down qoidasi buzildi. Yuqori ruxsat darajasiga "
                f"({subject.clearance_level} — {CLASSIFICATION_NAMES[subject.clearance_level]}) ega foydalanuvchi "
                f"quyi darajadagi ({target_classification} — {CLASSIFICATION_NAMES[target_classification]}) hujjatga yoza olmaydi."
            )
    else:
        rule_evaluated = "Default Deny"
        reason = f"Rad etildi: noma’lum amal turi ({normalized_action})."

    audit_id: int | None = None
    if record_audit:
        audit_actor = actor_override or subject
        effective_action = audit_action or (
            f"DOCUMENT_{normalized_action}" if decision == "ALLOW" else "ACCESS_DENIED"
        )
        entry = record_audit_event(
            db,
            actor_id=audit_actor.id,
            actor_username=audit_actor.username,
            action=effective_action,
            resource_type="document" if document else "mac_policy",
            resource_id=obj_id if obj_id is not None else f"level:{target_classification}",
            decision=decision,
            reason=reason,
            policy_version=policy_version,
            request_id=request_id,
            ip_address=ip_address,
            commit=True,
        )
        audit_id = entry.id

    return MACDecision(
        decision=decision,
        allowed=(decision == "ALLOW"),
        action=normalized_action,
        rule_evaluated=rule_evaluated,
        reason=reason,
        subject_id=subject.id,
        subject_username=subject.username,
        subject_full_name=subject.full_name,
        subject_clearance=subject.clearance_level,
        object_id=obj_id,
        object_title=obj_title,
        object_classification=target_classification,
        policy_version=policy_version,
        timestamp=now,
        audit_id=audit_id,
    )
