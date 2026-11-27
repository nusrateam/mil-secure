from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip, get_current_session_and_user, get_current_user, get_request_id
from app.core.config import settings
from app.core.security import (
    compute_session_expiry,
    generate_csrf_token,
    generate_session_token,
    verify_password,
)
from app.db.session import get_db
from app.models.audit import SystemSetting
from app.models.user import LoginAttempt, User, UserSession
from app.schemas.auth import AuthResponse, LoginRequest, UserProfileResponse
from app.services.audit_service import record_audit_event

router = APIRouter(prefix="/auth", tags=["Autentifikatsiya"])


def _get_rate_limit_params(db: Session) -> tuple[int, int]:
    sys_cfg = db.scalar(select(SystemSetting))
    if sys_cfg:
        return sys_cfg.max_login_attempts, sys_cfg.login_window_minutes
    return settings.LOGIN_MAX_ATTEMPTS, settings.LOGIN_WINDOW_MINUTES


def _get_session_timeout(db: Session) -> int:
    sys_cfg = db.scalar(select(SystemSetting))
    return sys_cfg.session_timeout_minutes if sys_cfg else settings.SESSION_TIMEOUT_MINUTES


@router.post("/login", response_model=AuthResponse)
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    ip_address = get_client_ip(request)
    req_id = get_request_id(request)
    username = payload.username.strip()

    max_attempts, window_minutes = _get_rate_limit_params(db)
    window_start = datetime.now(timezone.utc) - timedelta(minutes=window_minutes)

    recent_failures = db.scalar(
        select(func.count(LoginAttempt.id)).where(
            LoginAttempt.username == username,
            LoginAttempt.ip_address == ip_address,
            LoginAttempt.succeeded.is_(False),
            LoginAttempt.attempted_at >= window_start,
        )
    ) or 0

    if recent_failures >= max_attempts:
        record_audit_event(
            db,
            actor_username=username,
            action="LOGIN_RATE_LIMITED",
            resource_type="auth",
            resource_id=username,
            decision="DENY",
            reason=f"Kirish urinishlari limiti oshib ketdi ({max_attempts} ta / {window_minutes} daqiqa).",
            request_id=req_id,
            ip_address=ip_address,
        )
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Juda ko‘p muvaffaqiyatsiz urinish. {window_minutes} daqiqadan so‘ng qayta urinib ko‘ring.",
        )

    user = db.scalar(select(User).where(User.username == username))
    if not user or not verify_password(payload.password, user.password_hash):
        db.add(
            LoginAttempt(
                username=username,
                ip_address=ip_address,
                succeeded=False,
                attempted_at=datetime.now(timezone.utc),
            )
        )
        db.commit()
        record_audit_event(
            db,
            actor_id=user.id if user else None,
            actor_username=username,
            action="LOGIN_FAILURE",
            resource_type="auth",
            resource_id=username,
            decision="DENY",
            reason="Noto‘g‘ri foydalanuvchi nomi yoki parol.",
            request_id=req_id,
            ip_address=ip_address,
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Foydalanuvchi nomi yoki parol noto‘g‘ri.",
        )

    if not user.is_active:
        record_audit_event(
            db,
            actor_id=user.id,
            actor_username=user.username,
            action="LOGIN_BLOCKED_INACTIVE",
            resource_type="auth",
            resource_id=str(user.id),
            decision="DENY",
            reason="Nofaol foydalanuvchi tizimga kirishga urindi.",
            request_id=req_id,
            ip_address=ip_address,
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Sizning hisobingiz faol emas. Administratorga murojaat qiling.",
        )

    db.add(
        LoginAttempt(
            username=username,
            ip_address=ip_address,
            succeeded=True,
            attempted_at=datetime.now(timezone.utc),
        )
    )

    timeout_minutes = _get_session_timeout(db)
    raw_token, token_hash = generate_session_token()
    csrf_token = generate_csrf_token()
    expires_at = compute_session_expiry(timeout_minutes)

    user_agent = (request.headers.get("User-Agent") or "")[:250]
    session_obj = UserSession(
        user_id=user.id,
        token_hash=token_hash,
        csrf_token=csrf_token,
        expires_at=expires_at,
        ip_address=ip_address,
        user_agent=user_agent,
    )
    db.add(session_obj)
    db.commit()

    max_age = timeout_minutes * 60
    response.set_cookie(
        key=settings.SESSION_COOKIE_NAME,
        value=raw_token,
        httponly=True,
        samesite=settings.COOKIE_SAMESITE,
        secure=settings.COOKIE_SECURE,
        max_age=max_age,
        path="/",
    )
    response.set_cookie(
        key=settings.CSRF_COOKIE_NAME,
        value=csrf_token,
        httponly=False,
        samesite=settings.COOKIE_SAMESITE,
        secure=settings.COOKIE_SECURE,
        max_age=max_age,
        path="/",
    )

    record_audit_event(
        db,
        actor_id=user.id,
        actor_username=user.username,
        action="LOGIN_SUCCESS",
        resource_type="auth",
        resource_id=str(user.id),
        decision="ALLOW",
        reason="Tizimga muvaffaqiyatli kirildi.",
        request_id=req_id,
        ip_address=ip_address,
    )

    return AuthResponse(
        user=UserProfileResponse.model_validate(user),
        csrf_token=csrf_token,
        access_token=raw_token,
        expires_at=expires_at,
        message="Tizimga muvaffaqiyatli kirildi.",
    )


@router.post("/logout")
def logout(
    request: Request,
    response: Response,
    session_and_user: tuple[UserSession, User] = Depends(get_current_session_and_user),
    db: Session = Depends(get_db),
):
    session_obj, current_user = session_and_user
    session_obj.revoked_at = datetime.now(timezone.utc)
    db.commit()

    response.delete_cookie(key=settings.SESSION_COOKIE_NAME, path="/")
    response.delete_cookie(key=settings.CSRF_COOKIE_NAME, path="/")

    record_audit_event(
        db,
        actor_id=current_user.id,
        actor_username=current_user.username,
        action="LOGOUT",
        resource_type="auth",
        resource_id=str(current_user.id),
        decision="INFO",
        reason="Foydalanuvchi tizimdan chiqdi.",
        request_id=get_request_id(request),
        ip_address=get_client_ip(request),
    )
    return {"message": "Tizimdan muvaffaqiyatli chiqildi."}


@router.get("/me", response_model=UserProfileResponse)
def get_me(current_user: User = Depends(get_current_user)):
    return UserProfileResponse.model_validate(current_user)
