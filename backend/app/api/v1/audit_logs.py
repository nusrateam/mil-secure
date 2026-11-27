import csv
from datetime import datetime, time, timezone
import io

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import StreamingResponse
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip, get_request_id, require_roles
from app.db.session import get_db
from app.models.audit import AuditLog
from app.models.user import User, UserRole
from app.schemas.audit import AuditLogItem, PaginatedAuditLogsResponse
from app.services.audit_service import record_audit_event

router = APIRouter(prefix="/audit-logs", tags=["Audit jurnali"])

FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def _sanitize_csv_cell(value: object) -> str:
    if value is None:
        return ""
    text = str(value)
    if text and text[0] in FORMULA_PREFIXES:
        return "'" + text
    return text


def _build_audit_filters(
    date_from: str | None,
    date_to: str | None,
    actor: str | None,
    action: str | None,
    decision: str | None,
    search: str | None,
):
    filters = []
    if date_from:
        try:
            d_from = datetime.strptime(date_from, "%Y-%m-%d").date()
            filters.append(AuditLog.timestamp >= datetime.combine(d_from, time.min, tzinfo=timezone.utc))
        except ValueError:
            pass
    if date_to:
        try:
            d_to = datetime.strptime(date_to, "%Y-%m-%d").date()
            filters.append(AuditLog.timestamp <= datetime.combine(d_to, time.max, tzinfo=timezone.utc))
        except ValueError:
            pass
    if actor:
        filters.append(AuditLog.actor_username.ilike(f"%{actor.strip()}%"))
    if action:
        filters.append(AuditLog.action == action.strip())
    if decision:
        filters.append(AuditLog.decision == decision.strip().upper())
    if search:
        pattern = f"%{search.strip()}%"
        filters.append(
            or_(
                AuditLog.actor_username.ilike(pattern),
                AuditLog.action.ilike(pattern),
                AuditLog.reason.ilike(pattern),
                AuditLog.resource_type.ilike(pattern),
                AuditLog.request_id.ilike(pattern),
            )
        )
    return filters


@router.get("", response_model=PaginatedAuditLogsResponse)
def list_audit_logs(
    date_from: str | None = Query(default=None),
    date_to: str | None = Query(default=None),
    actor: str | None = Query(default=None),
    action: str | None = Query(default=None),
    decision: str | None = Query(default=None),
    search: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=15, ge=1, le=100),
    current_user: User = Depends(
        require_roles(
            UserRole.SUPER_ADMINISTRATOR,
            UserRole.SECURITY_ADMINISTRATOR,
            UserRole.AUDITOR,
        )
    ),
    db: Session = Depends(get_db),
):
    filters = _build_audit_filters(date_from, date_to, actor, action, decision, search)
    stmt = select(AuditLog)
    count_stmt = select(func.count(AuditLog.id))
    if filters:
        stmt = stmt.where(*filters)
        count_stmt = count_stmt.where(*filters)

    total = db.scalar(count_stmt) or 0
    rows = db.scalars(
        stmt.order_by(AuditLog.timestamp.desc(), AuditLog.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()

    return PaginatedAuditLogsResponse(
        items=[AuditLogItem.model_validate(r) for r in rows],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/export")
def export_audit_logs_csv(
    request: Request,
    date_from: str | None = Query(default=None),
    date_to: str | None = Query(default=None),
    actor: str | None = Query(default=None),
    action: str | None = Query(default=None),
    decision: str | None = Query(default=None),
    search: str | None = Query(default=None),
    current_user: User = Depends(
        require_roles(
            UserRole.SUPER_ADMINISTRATOR,
            UserRole.SECURITY_ADMINISTRATOR,
            UserRole.AUDITOR,
        )
    ),
    db: Session = Depends(get_db),
):
    filters = _build_audit_filters(date_from, date_to, actor, action, decision, search)
    stmt = select(AuditLog)
    if filters:
        stmt = stmt.where(*filters)

    rows = db.scalars(stmt.order_by(AuditLog.timestamp.desc(), AuditLog.id.desc()).limit(5000)).all()

    record_audit_event(
        db,
        actor_id=current_user.id,
        actor_username=current_user.username,
        action="AUDIT_EXPORT",
        resource_type="audit_logs",
        resource_id="csv",
        decision="ALLOW",
        reason=f"Audit jurnali CSV formatida eksport qilindi ({len(rows)} ta yozuv).",
        request_id=get_request_id(request),
        ip_address=get_client_ip(request),
    )

    buffer = io.StringIO()
    buffer.write("\ufeff")
    writer = csv.writer(buffer, quoting=csv.QUOTE_MINIMAL)
    writer.writerow(
        [
            "ID",
            "Vaqt (UTC)",
            "Foydalanuvchi",
            "Amal",
            "Resurs turi",
            "Resurs ID",
            "Natija",
            "Sabab",
            "Siyosat versiyasi",
            "So‘rov ID",
        ]
    )
    for row in rows:
        writer.writerow(
            [
                row.id,
                row.timestamp.isoformat() if row.timestamp else "",
                _sanitize_csv_cell(row.actor_username or "tizim"),
                _sanitize_csv_cell(row.action),
                _sanitize_csv_cell(row.resource_type),
                _sanitize_csv_cell(row.resource_id or ""),
                _sanitize_csv_cell(row.decision),
                _sanitize_csv_cell(row.reason),
                _sanitize_csv_cell(row.policy_version),
                _sanitize_csv_cell(row.request_id),
            ]
        )

    csv_bytes = buffer.getvalue().encode("utf-8")
    return StreamingResponse(
        iter([csv_bytes]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="mil-secure-audit-logs.csv"'},
    )
