from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_client_ip, get_current_user, get_request_id, require_roles
from app.db.session import get_db
from app.models.document import AccessRequest, Document, RequestStatus
from app.models.user import User, UserRole
from app.schemas.document import (
    AccessRequestCreate,
    AccessRequestItem,
    AccessRequestReview,
    PaginatedAccessRequestsResponse,
)
from app.services.audit_service import record_audit_event

router = APIRouter(prefix="/access-requests", tags=["Kirish so‘rovlari"])


def _to_item(req: AccessRequest) -> AccessRequestItem:
    return AccessRequestItem(
        id=req.id,
        requester_id=req.requester_id,
        requester_name=req.requester.full_name if req.requester else "Noma’lum",
        requester_username=req.requester.username if req.requester else "unknown",
        requester_clearance=req.requester.clearance_level if req.requester else 1,
        document_id=req.document_id,
        document_title=req.document.title if req.document else "O‘chirilgan hujjat",
        document_classification=req.document.classification_level if req.document else 1,
        requested_action=req.requested_action,
        reason=req.reason,
        status=req.status,
        reviewed_by=req.reviewed_by,
        reviewer_name=req.reviewer.full_name if req.reviewer else None,
        review_note=req.review_note,
        reviewed_at=req.reviewed_at,
        created_at=req.created_at,
        updated_at=req.updated_at,
    )


@router.get("", response_model=PaginatedAccessRequestsResponse)
def list_access_requests(
    status_filter: str | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(AccessRequest).options(
        joinedload(AccessRequest.requester),
        joinedload(AccessRequest.reviewer),
        joinedload(AccessRequest.document),
    )
    count_stmt = select(func.count(AccessRequest.id))

    filters = []
    if current_user.role == UserRole.STAFF.value:
        filters.append(AccessRequest.requester_id == current_user.id)
    if status_filter:
        filters.append(AccessRequest.status == status_filter)

    if filters:
        stmt = stmt.where(*filters)
        count_stmt = count_stmt.where(*filters)

    total = db.scalar(count_stmt) or 0
    rows = db.scalars(
        stmt.order_by(AccessRequest.created_at.desc(), AccessRequest.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()

    return PaginatedAccessRequestsResponse(
        items=[_to_item(r) for r in rows],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.post("", response_model=AccessRequestItem, status_code=status.HTTP_201_CREATED)
def create_access_request(
    payload: AccessRequestCreate,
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
    doc = db.get(Document, payload.document_id)
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hujjat topilmadi.")

    req = AccessRequest(
        requester_id=current_user.id,
        document_id=doc.id,
        requested_action=payload.requested_action,
        reason=payload.reason.strip(),
        status=RequestStatus.PENDING.value,
    )
    db.add(req)
    db.commit()
    db.refresh(req)

    record_audit_event(
        db,
        actor_id=current_user.id,
        actor_username=current_user.username,
        action="REQUEST_SUBMIT",
        resource_type="access_request",
        resource_id=str(req.id),
        decision="INFO",
        reason=f"Hujjat #{doc.id} uchun {payload.requested_action} kirish so‘rovi yuborildi.",
        request_id=get_request_id(request),
        ip_address=get_client_ip(request),
    )

    req = db.scalar(
        select(AccessRequest)
        .options(
            joinedload(AccessRequest.requester),
            joinedload(AccessRequest.reviewer),
            joinedload(AccessRequest.document),
        )
        .where(AccessRequest.id == req.id)
    )
    return _to_item(req)


@router.post("/{request_id}/approve", response_model=AccessRequestItem)
def approve_access_request(
    request_id: int,
    payload: AccessRequestReview,
    request: Request,
    current_user: User = Depends(
        require_roles(UserRole.SUPER_ADMINISTRATOR, UserRole.SECURITY_ADMINISTRATOR)
    ),
    db: Session = Depends(get_db),
):
    req = db.scalar(
        select(AccessRequest)
        .options(
            joinedload(AccessRequest.requester),
            joinedload(AccessRequest.reviewer),
            joinedload(AccessRequest.document),
        )
        .where(AccessRequest.id == request_id)
    )
    if not req:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="So‘rov topilmadi.")

    if req.status != RequestStatus.PENDING.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Faqat kutilayotgan so‘rovlarni ko‘rib chiqish mumkin.",
        )

    # IMPORTANT: Approval NEVER increases user clearance or overrides MAC policy!
    req.status = RequestStatus.APPROVED.value
    req.reviewed_by = current_user.id
    req.review_note = (
        payload.review_note.strip()
        if payload.review_note and payload.review_note.strip()
        else "Ma’muriy so‘rov tasdiqlandi. Eslatma: MAC qoidalari o‘z kuchida qoladi."
    )
    req.reviewed_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(req)

    record_audit_event(
        db,
        actor_id=current_user.id,
        actor_username=current_user.username,
        action="REQUEST_APPROVE",
        resource_type="access_request",
        resource_id=str(req.id),
        decision="ALLOW",
        reason=f"Kirish so‘rovi #{req.id} tasdiqlandi (MAC siyosati bekor qilinmaydi).",
        request_id=get_request_id(request),
        ip_address=get_client_ip(request),
    )
    return _to_item(req)


@router.post("/{request_id}/reject", response_model=AccessRequestItem)
def reject_access_request(
    request_id: int,
    payload: AccessRequestReview,
    request: Request,
    current_user: User = Depends(
        require_roles(UserRole.SUPER_ADMINISTRATOR, UserRole.SECURITY_ADMINISTRATOR)
    ),
    db: Session = Depends(get_db),
):
    req = db.scalar(
        select(AccessRequest)
        .options(
            joinedload(AccessRequest.requester),
            joinedload(AccessRequest.reviewer),
            joinedload(AccessRequest.document),
        )
        .where(AccessRequest.id == request_id)
    )
    if not req:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="So‘rov topilmadi.")

    if req.status != RequestStatus.PENDING.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Faqat kutilayotgan so‘rovlarni ko‘rib chiqish mumkin.",
        )

    req.status = RequestStatus.REJECTED.value
    req.reviewed_by = current_user.id
    req.review_note = (
        payload.review_note.strip()
        if payload.review_note and payload.review_note.strip()
        else "Kirish so‘rovi rad etildi."
    )
    req.reviewed_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(req)

    record_audit_event(
        db,
        actor_id=current_user.id,
        actor_username=current_user.username,
        action="REQUEST_REJECT",
        resource_type="access_request",
        resource_id=str(req.id),
        decision="INFO",
        reason=f"Kirish so‘rovi #{req.id} rad etildi.",
        request_id=get_request_id(request),
        ip_address=get_client_ip(request),
    )
    return _to_item(req)
