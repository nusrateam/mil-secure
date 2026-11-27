from fastapi import APIRouter, Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip, get_current_user, get_request_id, require_roles
from app.core.config import settings
from app.db.session import get_db
from app.models.audit import PolicyVersion, SystemSetting
from app.models.user import User, UserRole
from app.schemas.audit import SystemSettingsResponse, SystemSettingsUpdateRequest
from app.services.audit_service import record_audit_event

router = APIRouter(prefix="/settings", tags=["Sozlamalar"])


def _get_or_init_settings(db: Session) -> SystemSetting:
    cfg = db.scalar(select(SystemSetting))
    if not cfg:
        cfg = SystemSetting(
            app_name=settings.APP_NAME,
            tagline=settings.APP_TAGLINE,
            session_timeout_minutes=settings.SESSION_TIMEOUT_MINUTES,
            audit_retention_days=settings.AUDIT_RETENTION_DAYS,
            max_login_attempts=settings.LOGIN_MAX_ATTEMPTS,
            login_window_minutes=settings.LOGIN_WINDOW_MINUTES,
        )
        db.add(cfg)
        db.commit()
        db.refresh(cfg)
    return cfg


def _to_response(db: Session, cfg: SystemSetting) -> SystemSettingsResponse:
    policy = db.scalar(
        select(PolicyVersion).where(PolicyVersion.is_active.is_(True)).order_by(PolicyVersion.id.desc())
    )
    db_engine = "PostgreSQL" if settings.DATABASE_URL.startswith("postgresql") else "SQLite (lokal o‘quv rejimi)"
    return SystemSettingsResponse(
        app_name=cfg.app_name,
        tagline=cfg.tagline,
        session_timeout_minutes=cfg.session_timeout_minutes,
        audit_retention_days=cfg.audit_retention_days,
        max_login_attempts=cfg.max_login_attempts,
        login_window_minutes=cfg.login_window_minutes,
        educational_banner=cfg.educational_banner,
        active_policy_version=policy.version if policy else "BLP-1.0",
        active_policy_name=policy.name if policy else "Bell-LaPadula Standart MAC Siyosati",
        active_policy_description=policy.description if policy else "No Read Up va No Write Down qoidalari",
        database_engine=db_engine,
        environment=settings.ENVIRONMENT,
        updated_at=cfg.updated_at,
    )


@router.get("", response_model=SystemSettingsResponse)
def get_system_settings(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cfg = _get_or_init_settings(db)
    return _to_response(db, cfg)


@router.patch("", response_model=SystemSettingsResponse)
def update_system_settings(
    payload: SystemSettingsUpdateRequest,
    request: Request,
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    cfg = _get_or_init_settings(db)
    if payload.app_name is not None:
        cfg.app_name = payload.app_name.strip()
    if payload.tagline is not None:
        cfg.tagline = payload.tagline.strip()
    if payload.session_timeout_minutes is not None:
        cfg.session_timeout_minutes = payload.session_timeout_minutes
    if payload.audit_retention_days is not None:
        cfg.audit_retention_days = payload.audit_retention_days
    if payload.max_login_attempts is not None:
        cfg.max_login_attempts = payload.max_login_attempts
    if payload.login_window_minutes is not None:
        cfg.login_window_minutes = payload.login_window_minutes
    if payload.educational_banner is not None:
        cfg.educational_banner = payload.educational_banner.strip()
    cfg.updated_by = current_user.id

    db.commit()
    db.refresh(cfg)

    record_audit_event(
        db,
        actor_id=current_user.id,
        actor_username=current_user.username,
        action="POLICY_SETTINGS_UPDATE",
        resource_type="settings",
        resource_id="system",
        decision="ALLOW",
        reason="Tizim xavfsizlik sozlamalari yangilandi.",
        request_id=get_request_id(request),
        ip_address=get_client_ip(request),
    )

    return _to_response(db, cfg)
