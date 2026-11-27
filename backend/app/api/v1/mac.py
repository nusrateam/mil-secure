from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip, get_current_user, get_request_id
from app.db.session import get_db
from app.models.document import Document
from app.models.user import User, UserRole
from app.schemas.document import (
    MACEvaluateRequest,
    MACEvaluateResponse,
    MACSimulatorOptionDocument,
    MACSimulatorOptionUser,
    MACSimulatorOptionsResponse,
)
from app.services.mac_policy_service import evaluate_mac_policy

router = APIRouter(prefix="/mac", tags=["MAC Simulator"])


@router.get("/options", response_model=MACSimulatorOptionsResponse)
def get_simulator_options(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role == UserRole.STAFF.value:
        users = [current_user]
    else:
        users = db.scalars(select(User).order_by(User.clearance_level.desc(), User.full_name.asc())).all()

    docs = db.scalars(select(Document).order_by(Document.classification_level.asc(), Document.title.asc())).all()

    return MACSimulatorOptionsResponse(
        users=[
            MACSimulatorOptionUser(
                id=u.id,
                full_name=u.full_name,
                username=u.username,
                clearance_level=u.clearance_level,
                is_active=u.is_active,
            )
            for u in users
        ],
        documents=[
            MACSimulatorOptionDocument(
                id=d.id,
                title=d.title,
                classification_level=d.classification_level,
            )
            for d in docs
        ],
    )


@router.post("/evaluate", response_model=MACEvaluateResponse)
def evaluate_mac_simulation(
    payload: MACEvaluateRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role == UserRole.STAFF.value and payload.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Xodim simulyatorda faqat o‘z foydalanuvchi hisobini tekshirishi mumkin.",
        )

    subject = db.get(User, payload.user_id)
    if not subject:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tanlangan foydalanuvchi topilmadi.")

    doc = db.get(Document, payload.document_id)
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tanlangan hujjat topilmadi.")

    result = evaluate_mac_policy(
        db,
        subject=subject,
        action=payload.action,
        target_classification=doc.classification_level,
        document=doc,
        record_audit=True,
        audit_action="MAC_SIMULATE",
        request_id=get_request_id(request),
        ip_address=get_client_ip(request),
        actor_override=current_user,
    )

    return MACEvaluateResponse(
        decision=result.decision,
        allowed=result.allowed,
        action=result.action,
        rule_evaluated=result.rule_evaluated,
        reason=result.reason,
        subject_id=result.subject_id,
        subject_username=result.subject_username,
        subject_full_name=result.subject_full_name,
        subject_clearance=result.subject_clearance,
        object_id=result.object_id or doc.id,
        object_title=result.object_title or doc.title,
        object_classification=result.object_classification,
        policy_version=result.policy_version,
        timestamp=result.timestamp,
        audit_id=result.audit_id,
    )
