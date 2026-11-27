from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import JSONResponse
from sqlalchemy import asc, desc, func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_client_ip, get_current_user, get_request_id, require_roles
from app.db.session import get_db
from app.models.document import ClassificationLevel, Document
from app.models.user import User, UserRole
from app.schemas.document import (
    DocumentCreateRequest,
    DocumentDetailResponse,
    DocumentListItem,
    DocumentUpdateRequest,
    PaginatedDocumentsResponse,
)
from app.services.audit_service import record_audit_event
from app.services.mac_policy_service import CLASSIFICATION_NAMES, evaluate_mac_policy

router = APIRouter(prefix="/documents", tags=["Hujjatlar"])


def _to_list_item(doc: Document) -> DocumentListItem:
    return DocumentListItem(
        id=doc.id,
        title=doc.title,
        description=doc.description,
        classification_level=doc.classification_level,
        classification_name=CLASSIFICATION_NAMES.get(doc.classification_level, "NOMA’LUM"),
        owner_id=doc.owner_id,
        owner_name=doc.owner.full_name if doc.owner else "Noma’lum",
        status=doc.status,
        created_at=doc.created_at,
        updated_at=doc.updated_at,
    )


@router.get("", response_model=PaginatedDocumentsResponse)
def list_documents(
    search: str | None = Query(default=None, max_length=120),
    classification_level: int | None = Query(default=None, ge=1, le=4),
    owner_id: int | None = Query(default=None, gt=0),
    status_filter: str | None = Query(default=None, alias="status"),
    sort_by: str = Query(default="created_at"),
    sort_dir: str = Query(default="desc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(Document).options(joinedload(Document.owner))
    count_stmt = select(func.count(Document.id))

    filters = []
    if search:
        pattern = f"%{search.strip()}%"
        # Never search inside protected `content` via list endpoint
        filters.append(or_(Document.title.ilike(pattern), Document.description.ilike(pattern)))
    if classification_level is not None:
        filters.append(Document.classification_level == classification_level)
    if owner_id is not None:
        filters.append(Document.owner_id == owner_id)
    if status_filter:
        filters.append(Document.status == status_filter)

    if filters:
        stmt = stmt.where(*filters)
        count_stmt = count_stmt.where(*filters)

    sort_col_map = {
        "created_at": Document.created_at,
        "updated_at": Document.updated_at,
        "title": Document.title,
        "classification_level": Document.classification_level,
    }
    sort_col = sort_col_map.get(sort_by, Document.created_at)
    order_expr = asc(sort_col) if sort_dir.lower() == "asc" else desc(sort_col)

    total = db.scalar(count_stmt) or 0
    docs = db.scalars(
        stmt.order_by(order_expr, Document.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()

    return PaginatedDocumentsResponse(
        items=[_to_list_item(d) for d in docs],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.post("", response_model=DocumentListItem, status_code=status.HTTP_201_CREATED)
def create_document(
    payload: DocumentCreateRequest,
    request: Request,
    current_user: User = Depends(
        require_roles(
            UserRole.SUPER_ADMINISTRATOR,
            UserRole.SECURITY_ADMINISTRATOR,
            UserRole.STAFF,
        )
    ),
    db: Session = Depends(get_db),
):
    if not db.get(ClassificationLevel, payload.classification_level):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Noto‘g‘ri tasniflash darajasi.",
        )

    mac_decision = evaluate_mac_policy(
        db,
        subject=current_user,
        action="CREATE",
        target_classification=payload.classification_level,
        record_audit=True,
        audit_action="DOCUMENT_CREATE",
        request_id=get_request_id(request),
        ip_address=get_client_ip(request),
    )
    if not mac_decision.allowed:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "message": mac_decision.reason,
                "decision": mac_decision.decision,
                "rule_evaluated": mac_decision.rule_evaluated,
                "policy_version": mac_decision.policy_version,
                "audit_id": mac_decision.audit_id,
            },
        )

    doc = Document(
        title=payload.title.strip(),
        description=payload.description.strip(),
        classification_level=payload.classification_level,
        owner_id=current_user.id,
        content=payload.content,
        status=payload.status,
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)
    doc = db.scalar(select(Document).options(joinedload(Document.owner)).where(Document.id == doc.id))
    return _to_list_item(doc)


@router.get("/{document_id}", response_model=DocumentDetailResponse)
def get_document_detail(
    document_id: int,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.scalar(
        select(Document).options(joinedload(Document.owner)).where(Document.id == document_id)
    )
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hujjat topilmadi.")

    mac_decision = evaluate_mac_policy(
        db,
        subject=current_user,
        action="READ",
        target_classification=doc.classification_level,
        document=doc,
        record_audit=True,
        request_id=get_request_id(request),
        ip_address=get_client_ip(request),
    )

    if not mac_decision.allowed:
        return JSONResponse(
            status_code=status.HTTP_403_FORBIDDEN,
            content={
                "detail": mac_decision.reason,
                "decision": mac_decision.decision,
                "rule_evaluated": mac_decision.rule_evaluated,
                "reason": mac_decision.reason,
                "policy_version": mac_decision.policy_version,
                "audit_id": mac_decision.audit_id,
                "document_id": doc.id,
                "classification_level": doc.classification_level,
            },
        )

    return DocumentDetailResponse(
        id=doc.id,
        title=doc.title,
        description=doc.description,
        classification_level=doc.classification_level,
        classification_name=CLASSIFICATION_NAMES.get(doc.classification_level, "NOMA’LUM"),
        owner_id=doc.owner_id,
        owner_name=doc.owner.full_name if doc.owner else "Noma’lum",
        status=doc.status,
        content=doc.content,
        created_at=doc.created_at,
        updated_at=doc.updated_at,
        mac_decision=mac_decision.decision,
        policy_version=mac_decision.policy_version,
    )


@router.patch("/{document_id}", response_model=DocumentListItem)
def update_document(
    document_id: int,
    payload: DocumentUpdateRequest,
    request: Request,
    current_user: User = Depends(
        require_roles(
            UserRole.SUPER_ADMINISTRATOR,
            UserRole.SECURITY_ADMINISTRATOR,
            UserRole.STAFF,
        )
    ),
    db: Session = Depends(get_db),
):
    doc = db.scalar(
        select(Document).options(joinedload(Document.owner)).where(Document.id == document_id)
    )
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hujjat topilmadi.")

    if current_user.role == UserRole.STAFF.value and doc.owner_id != current_user.id:
        record_audit_event(
            db,
            actor_id=current_user.id,
            actor_username=current_user.username,
            action="ACCESS_DENIED",
            resource_type="document",
            resource_id=str(doc.id),
            decision="DENY",
            reason="Xodim faqat o‘ziga tegishli hujjatlarni tahrirlashi mumkin.",
            request_id=get_request_id(request),
            ip_address=get_client_ip(request),
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Siz faqat o‘zingiz yaratgan hujjatlarni tahrirlashingiz mumkin.",
        )

    # Check MAC WRITE on current document classification (No Write Down)
    mac_current = evaluate_mac_policy(
        db,
        subject=current_user,
        action="WRITE",
        target_classification=doc.classification_level,
        document=doc,
        record_audit=True,
        request_id=get_request_id(request),
        ip_address=get_client_ip(request),
    )
    if not mac_current.allowed:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "message": mac_current.reason,
                "decision": mac_current.decision,
                "rule_evaluated": mac_current.rule_evaluated,
                "policy_version": mac_current.policy_version,
                "audit_id": mac_current.audit_id,
            },
        )

    if payload.classification_level is not None and payload.classification_level != doc.classification_level:
        if not db.get(ClassificationLevel, payload.classification_level):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Noto‘g‘ri tasniflash darajasi.",
            )
        mac_target = evaluate_mac_policy(
            db,
            subject=current_user,
            action="WRITE",
            target_classification=payload.classification_level,
            document=doc,
            record_audit=True,
            request_id=get_request_id(request),
            ip_address=get_client_ip(request),
        )
        if not mac_target.allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "message": mac_target.reason,
                    "decision": mac_target.decision,
                    "rule_evaluated": mac_target.rule_evaluated,
                    "policy_version": mac_target.policy_version,
                    "audit_id": mac_target.audit_id,
                },
            )
        doc.classification_level = payload.classification_level

    if payload.title is not None:
        doc.title = payload.title.strip()
    if payload.description is not None:
        doc.description = payload.description.strip()
    if payload.content is not None:
        doc.content = payload.content
    if payload.status is not None:
        doc.status = payload.status

    db.commit()
    db.refresh(doc)
    return _to_list_item(doc)


@router.delete("/{document_id}")
def delete_document(
    document_id: int,
    request: Request,
    current_user: User = Depends(
        require_roles(
            UserRole.SUPER_ADMINISTRATOR,
            UserRole.SECURITY_ADMINISTRATOR,
            UserRole.STAFF,
        )
    ),
    db: Session = Depends(get_db),
):
    doc = db.get(Document, document_id)
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hujjat topilmadi.")

    if current_user.role == UserRole.STAFF.value and doc.owner_id != current_user.id:
        record_audit_event(
            db,
            actor_id=current_user.id,
            actor_username=current_user.username,
            action="ACCESS_DENIED",
            resource_type="document",
            resource_id=str(doc.id),
            decision="DENY",
            reason="Xodim boshqa foydalanuvchi hujjatini o‘chirishga urindi.",
            request_id=get_request_id(request),
            ip_address=get_client_ip(request),
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Siz boshqa foydalanuvchi hujjatini o‘chira olmaysiz.",
        )

    mac_decision = evaluate_mac_policy(
        db,
        subject=current_user,
        action="DELETE",
        target_classification=doc.classification_level,
        document=doc,
        record_audit=True,
        audit_action="DOCUMENT_DELETE",
        request_id=get_request_id(request),
        ip_address=get_client_ip(request),
    )
    if not mac_decision.allowed:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "message": mac_decision.reason,
                "decision": mac_decision.decision,
                "rule_evaluated": mac_decision.rule_evaluated,
                "policy_version": mac_decision.policy_version,
                "audit_id": mac_decision.audit_id,
            },
        )

    db.delete(doc)
    db.commit()
    return {"message": "Hujjat muvaffaqiyatli o‘chirildi."}
