from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip, get_request_id, require_roles
from app.core.security import hash_password
from app.db.session import get_db
from app.models.user import User, UserRole, UserSession
from app.schemas.user import (
    PaginatedUsersResponse,
    UserCreateRequest,
    UserListItem,
    UserStatusUpdateRequest,
    UserUpdateRequest,
)
from app.services.audit_service import record_audit_event

router = APIRouter(prefix="/users", tags=["Foydalanuvchilar"])


@router.get("", response_model=PaginatedUsersResponse)
def list_users(
    search: str | None = Query(default=None, max_length=100),
    role: str | None = Query(default=None),
    clearance_level: int | None = Query(default=None, ge=1, le=4),
    is_active: bool | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=100),
    current_user: User = Depends(
        require_roles(
            UserRole.SUPER_ADMINISTRATOR,
            UserRole.SECURITY_ADMINISTRATOR,
            UserRole.AUDITOR,
        )
    ),
    db: Session = Depends(get_db),
):
    stmt = select(User)
    count_stmt = select(func.count(User.id))

    filters = []
    if search:
        pattern = f"%{search.strip()}%"
        filters.append(
            or_(
                User.full_name.ilike(pattern),
                User.username.ilike(pattern),
                User.department.ilike(pattern),
            )
        )
    if role:
        filters.append(User.role == role)
    if clearance_level is not None:
        filters.append(User.clearance_level == clearance_level)
    if is_active is not None:
        filters.append(User.is_active.is_(is_active))

    if filters:
        stmt = stmt.where(*filters)
        count_stmt = count_stmt.where(*filters)

    total = db.scalar(count_stmt) or 0
    items = db.scalars(
        stmt.order_by(User.id.asc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()

    return PaginatedUsersResponse(
        items=[UserListItem.model_validate(u) for u in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.post("", response_model=UserListItem, status_code=status.HTTP_201_CREATED)
def create_user(
    payload: UserCreateRequest,
    request: Request,
    current_user: User = Depends(
        require_roles(UserRole.SUPER_ADMINISTRATOR, UserRole.SECURITY_ADMINISTRATOR)
    ),
    db: Session = Depends(get_db),
):
    if (
        current_user.role == UserRole.SECURITY_ADMINISTRATOR.value
        and payload.role == UserRole.SUPER_ADMINISTRATOR.value
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Xavfsizlik administratori Super administrator yarata olmaydi.",
        )

    username = payload.username.strip().lower()
    if db.scalar(select(User).where(User.username == username)):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Bu foydalanuvchi nomi allaqachon mavjud.",
        )

    new_user = User(
        full_name=payload.full_name.strip(),
        username=username,
        department=payload.department.strip(),
        password_hash=hash_password(payload.password),
        role=payload.role,
        clearance_level=payload.clearance_level,
        is_active=payload.is_active,
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    record_audit_event(
        db,
        actor_id=current_user.id,
        actor_username=current_user.username,
        action="USER_CREATE",
        resource_type="user",
        resource_id=str(new_user.id),
        decision="ALLOW",
        reason=f"Yangi foydalanuvchi yaratildi: {new_user.username} (rol={new_user.role}, daraja={new_user.clearance_level}).",
        request_id=get_request_id(request),
        ip_address=get_client_ip(request),
    )

    return UserListItem.model_validate(new_user)


@router.get("/{user_id}", response_model=UserListItem)
def get_user(
    user_id: int,
    current_user: User = Depends(
        require_roles(
            UserRole.SUPER_ADMINISTRATOR,
            UserRole.SECURITY_ADMINISTRATOR,
            UserRole.AUDITOR,
        )
    ),
    db: Session = Depends(get_db),
):
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Foydalanuvchi topilmadi.")
    return UserListItem.model_validate(user)


@router.patch("/{user_id}", response_model=UserListItem)
def update_user(
    user_id: int,
    payload: UserUpdateRequest,
    request: Request,
    current_user: User = Depends(
        require_roles(UserRole.SUPER_ADMINISTRATOR, UserRole.SECURITY_ADMINISTRATOR)
    ),
    db: Session = Depends(get_db),
):
    target_user = db.get(User, user_id)
    if not target_user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Foydalanuvchi topilmadi.")

    # Never allow any user (even Super Admin) to elevate or change their own clearance level or role
    if target_user.id == current_user.id:
        if payload.clearance_level is not None and payload.clearance_level != target_user.clearance_level:
            record_audit_event(
                db,
                actor_id=current_user.id,
                actor_username=current_user.username,
                action="SELF_CLEARANCE_CHANGE_DENIED",
                resource_type="user",
                resource_id=str(target_user.id),
                decision="DENY",
                reason="Foydalanuvchi o‘z ruxsat darajasini o‘zgartirishga urindi.",
                request_id=get_request_id(request),
                ip_address=get_client_ip(request),
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Foydalanuvchi o‘z ruxsat darajasini o‘zgartira olmaydi.",
            )
        if payload.role is not None and payload.role != target_user.role:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Foydalanuvchi o‘z rolini o‘zgartira olmaydi.",
            )
        if payload.is_active is False:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Foydalanuvchi o‘z hisobini nofaol qila olmaydi.",
            )

    if current_user.role == UserRole.SECURITY_ADMINISTRATOR.value:
        if target_user.role == UserRole.SUPER_ADMINISTRATOR.value:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Xavfsizlik administratori Super administrator hisobini tahrirlay olmaydi.",
            )
        if payload.role == UserRole.SUPER_ADMINISTRATOR.value:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Xavfsizlik administratori Super administrator rolini bera olmaydi.",
            )

    if payload.full_name is not None:
        target_user.full_name = payload.full_name.strip()
    if payload.department is not None:
        target_user.department = payload.department.strip()
    if payload.password is not None:
        target_user.password_hash = hash_password(payload.password)
    if payload.role is not None:
        target_user.role = payload.role
    if payload.clearance_level is not None:
        target_user.clearance_level = payload.clearance_level
    if payload.is_active is not None:
        target_user.is_active = payload.is_active
        if not payload.is_active:
            _revoke_user_sessions(db, target_user.id)

    db.commit()
    db.refresh(target_user)

    record_audit_event(
        db,
        actor_id=current_user.id,
        actor_username=current_user.username,
        action="USER_UPDATE",
        resource_type="user",
        resource_id=str(target_user.id),
        decision="ALLOW",
        reason=f"Foydalanuvchi ma’lumotlari yangilandi: {target_user.username} (daraja={target_user.clearance_level}, rol={target_user.role}).",
        request_id=get_request_id(request),
        ip_address=get_client_ip(request),
    )

    return UserListItem.model_validate(target_user)


@router.patch("/{user_id}/status", response_model=UserListItem)
def update_user_status(
    user_id: int,
    payload: UserStatusUpdateRequest,
    request: Request,
    current_user: User = Depends(
        require_roles(UserRole.SUPER_ADMINISTRATOR, UserRole.SECURITY_ADMINISTRATOR)
    ),
    db: Session = Depends(get_db),
):
    target_user = db.get(User, user_id)
    if not target_user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Foydalanuvchi topilmadi.")

    if target_user.id == current_user.id and not payload.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Foydalanuvchi o‘z hisobini o‘chirib qo‘ya olmaydi.",
        )

    if (
        current_user.role == UserRole.SECURITY_ADMINISTRATOR.value
        and target_user.role == UserRole.SUPER_ADMINISTRATOR.value
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Xavfsizlik administratori Super administrator holatini o‘zgartira olmaydi.",
        )

    target_user.is_active = payload.is_active
    if not payload.is_active:
        _revoke_user_sessions(db, target_user.id)

    db.commit()
    db.refresh(target_user)

    status_label = "faollashtirildi" if target_user.is_active else "nofaol qilindi"
    record_audit_event(
        db,
        actor_id=current_user.id,
        actor_username=current_user.username,
        action="USER_STATUS_CHANGE",
        resource_type="user",
        resource_id=str(target_user.id),
        decision="ALLOW",
        reason=f"Foydalanuvchi hisobi {status_label}: {target_user.username}.",
        request_id=get_request_id(request),
        ip_address=get_client_ip(request),
    )
    return UserListItem.model_validate(target_user)


def _revoke_user_sessions(db: Session, user_id: int) -> None:
    now = datetime.now(timezone.utc)
    sessions = db.scalars(
        select(UserSession).where(
            UserSession.user_id == user_id,
            UserSession.revoked_at.is_(None),
        )
    ).all()
    for sess in sessions:
        sess.revoked_at = now
