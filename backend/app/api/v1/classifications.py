from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip, get_current_user, get_request_id, require_roles
from app.db.session import get_db
from app.models.document import ClassificationLevel, Document
from app.models.user import User, UserRole
from app.schemas.audit import ClassificationStatItem, ClassificationUpdateRequest
from app.services.audit_service import record_audit_event

router = APIRouter(prefix="/classifications", tags=["Tasniflash darajalari"])


@router.get("", response_model=list[ClassificationStatItem])
def list_classifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    levels = db.scalars(select(ClassificationLevel).order_by(ClassificationLevel.level.asc())).all()
    doc_counts = dict(
        db.execute(
            select(Document.classification_level, func.count(Document.id)).group_by(Document.classification_level)
        ).all()
    )
    users = db.scalars(select(User)).all()

    result = []
    for lvl in levels:
        eligible_users = sum(1 for u in users if u.clearance_level >= lvl.level and u.is_active)
        result.append(
            ClassificationStatItem(
                level=lvl.level,
                code=lvl.code,
                name=lvl.name,
                description=lvl.description,
                badge_color=lvl.badge_color,
                is_educational=lvl.is_educational,
                document_count=doc_counts.get(lvl.level, 0),
                eligible_user_count=eligible_users,
                updated_at=lvl.updated_at,
            )
        )
    return result


@router.patch("/{level}", response_model=ClassificationStatItem)
def update_classification(
    level: int,
    payload: ClassificationUpdateRequest,
    request: Request,
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    lvl = db.get(ClassificationLevel, level)
    if not lvl:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tasniflash darajasi topilmadi.")

    if payload.name is not None:
        lvl.name = payload.name.strip()
    if payload.description is not None:
        lvl.description = payload.description.strip()

    db.commit()
    db.refresh(lvl)

    record_audit_event(
        db,
        actor_id=current_user.id,
        actor_username=current_user.username,
        action="CLASSIFICATION_UPDATE",
        resource_type="classification",
        resource_id=str(lvl.level),
        decision="ALLOW",
        reason=f"Tasniflash darajasi #{lvl.level} ({lvl.name}) tavsifi yangilandi.",
        request_id=get_request_id(request),
        ip_address=get_client_ip(request),
    )

    doc_count = db.scalar(select(func.count(Document.id)).where(Document.classification_level == lvl.level)) or 0
    eligible_users = (
        db.scalar(select(func.count(User.id)).where(User.clearance_level >= lvl.level, User.is_active.is_(True)))
        or 0
    )

    return ClassificationStatItem(
        level=lvl.level,
        code=lvl.code,
        name=lvl.name,
        description=lvl.description,
        badge_color=lvl.badge_color,
        is_educational=lvl.is_educational,
        document_count=doc_count,
        eligible_user_count=eligible_users,
        updated_at=lvl.updated_at,
    )
