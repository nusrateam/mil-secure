from datetime import datetime, timezone
import uuid
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.audit import AuditLog, PolicyVersion


def get_active_policy_version(db: Session) -> str:
    policy = db.scalar(
        select(PolicyVersion)
        .where(PolicyVersion.is_active.is_(True))
        .order_by(PolicyVersion.id.desc())
    )
    return policy.version if policy else "BLP-1.0"


def record_audit_event(
    db: Session,
    *,
    action: str,
    resource_type: str,
    decision: str,
    reason: str,
    actor_id: int | None = None,
    actor_username: str | None = None,
    resource_id: str | int | None = None,
    policy_version: str | None = None,
    request_id: str | None = None,
    ip_address: str | None = None,
    commit: bool = True,
) -> AuditLog:
    """Append an immutable audit event without storing secrets or document contents."""
    version = policy_version or get_active_policy_version(db)
    entry = AuditLog(
        timestamp=datetime.now(timezone.utc),
        actor_id=actor_id,
        actor_username=actor_username,
        action=action,
        resource_type=resource_type,
        resource_id=str(resource_id) if resource_id is not None else None,
        decision=decision,
        reason=reason,
        policy_version=version,
        request_id=request_id or str(uuid.uuid4()),
        ip_address=ip_address,
    )
    db.add(entry)
    if commit:
        db.commit()
        db.refresh(entry)
    else:
        db.flush()
    return entry
