from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.audit import AuditLog
from app.models.document import AccessRequest, ClassificationLevel, Document, RequestStatus
from app.models.user import User, UserRole
from app.schemas.audit import (
    AccessTrendPoint,
    AccessTrendsResponse,
    AnalyticsOverviewResponse,
    AuditLogItem,
)

router = APIRouter(prefix="/analytics", tags=["Tahlillar"])


@router.get("/overview", response_model=AnalyticsOverviewResponse)
def get_analytics_overview(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    total_users = db.scalar(select(func.count(User.id))) or 0
    active_users = db.scalar(select(func.count(User.id)).where(User.is_active.is_(True))) or 0
    total_documents = db.scalar(select(func.count(Document.id))) or 0

    pending_stmt = select(func.count(AccessRequest.id)).where(AccessRequest.status == RequestStatus.PENDING.value)
    if current_user.role == UserRole.STAFF.value:
        pending_stmt = pending_stmt.where(AccessRequest.requester_id == current_user.id)
    pending_requests = db.scalar(pending_stmt) or 0

    allow_stmt = select(func.count(AuditLog.id)).where(AuditLog.decision == "ALLOW")
    deny_stmt = select(func.count(AuditLog.id)).where(AuditLog.decision == "DENY")
    if current_user.role == UserRole.STAFF.value:
        allow_stmt = allow_stmt.where(AuditLog.actor_id == current_user.id)
        deny_stmt = deny_stmt.where(AuditLog.actor_id == current_user.id)

    allowed_actions = db.scalar(allow_stmt) or 0
    denied_actions = db.scalar(deny_stmt) or 0

    levels = db.scalars(select(ClassificationLevel).order_by(ClassificationLevel.level.asc())).all()
    doc_counts = dict(
        db.execute(
            select(Document.classification_level, func.count(Document.id)).group_by(Document.classification_level)
        ).all()
    )
    docs_by_class = [
        {
            "level": lvl.level,
            "name": lvl.name,
            "code": lvl.code,
            "color": lvl.badge_color,
            "count": doc_counts.get(lvl.level, 0),
        }
        for lvl in levels
    ]

    recent_stmt = select(AuditLog)
    if current_user.role == UserRole.STAFF.value:
        recent_stmt = recent_stmt.where(AuditLog.actor_id == current_user.id)
    recent_rows = db.scalars(
        recent_stmt.order_by(AuditLog.timestamp.desc(), AuditLog.id.desc()).limit(8)
    ).all()

    if current_user.role == UserRole.STAFF.value:
        activity_rows = [
            (
                current_user.username,
                allowed_actions,
                denied_actions,
            )
        ]
    else:
        raw_activity = db.execute(
            select(
                AuditLog.actor_username,
                AuditLog.decision,
                func.count(AuditLog.id),
            )
            .where(AuditLog.actor_username.is_not(None))
            .group_by(AuditLog.actor_username, AuditLog.decision)
        ).all()
        user_map: dict[str, dict[str, int]] = {}
        for uname, dec, cnt in raw_activity:
            entry = user_map.setdefault(uname, {"allow": 0, "deny": 0, "total": 0})
            if dec == "ALLOW":
                entry["allow"] += cnt
            elif dec == "DENY":
                entry["deny"] += cnt
            entry["total"] += cnt
        sorted_users = sorted(user_map.items(), key=lambda item: item[1]["total"], reverse=True)[:8]
        activity_rows = [(uname, vals["allow"], vals["deny"]) for uname, vals in sorted_users]

    activity_by_user = [
        {"username": uname, "allow": allow_cnt, "deny": deny_cnt}
        for uname, allow_cnt, deny_cnt in activity_rows
    ]

    return AnalyticsOverviewResponse(
        total_users=total_users,
        active_users=active_users,
        total_documents=total_documents,
        pending_requests=pending_requests,
        allowed_actions=allowed_actions,
        denied_actions=denied_actions,
        documents_by_classification=docs_by_class,
        recent_events=[AuditLogItem.model_validate(r) for r in recent_rows],
        activity_by_user=activity_by_user,
    )


@router.get("/access-trends", response_model=AccessTrendsResponse)
def get_access_trends(
    days: int = Query(default=7, ge=1, le=90),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    today = datetime.now(timezone.utc).date()
    start_date = today - timedelta(days=days - 1)
    start_dt = datetime.combine(start_date, datetime.min.time(), tzinfo=timezone.utc)

    stmt = select(AuditLog).where(
        AuditLog.timestamp >= start_dt,
        AuditLog.decision.in_(["ALLOW", "DENY"]),
    )
    if current_user.role == UserRole.STAFF.value:
        stmt = stmt.where(AuditLog.actor_id == current_user.id)

    logs = db.scalars(stmt).all()

    buckets: dict[str, dict[str, int]] = {}
    for i in range(days):
        d = (start_date + timedelta(days=i)).isoformat()
        buckets[d] = {"allow": 0, "deny": 0}

    for log in logs:
        ts = log.timestamp
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)
        d_key = ts.date().isoformat()
        if d_key in buckets:
            if log.decision == "ALLOW":
                buckets[d_key]["allow"] += 1
            elif log.decision == "DENY":
                buckets[d_key]["deny"] += 1

    series = [
        AccessTrendPoint(date=d_key, allow=vals["allow"], deny=vals["deny"])
        for d_key, vals in sorted(buckets.items())
    ]

    return AccessTrendsResponse(days=days, series=series)
