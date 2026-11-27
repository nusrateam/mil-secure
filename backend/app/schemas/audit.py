from datetime import datetime
from pydantic import BaseModel, Field


class AuditLogItem(BaseModel):
    id: int
    timestamp: datetime
    actor_id: int | None
    actor_username: str | None
    action: str
    resource_type: str
    resource_id: str | None
    decision: str
    reason: str
    policy_version: str
    request_id: str
    ip_address: str | None

    model_config = {"from_attributes": True}


class PaginatedAuditLogsResponse(BaseModel):
    items: list[AuditLogItem]
    total: int
    page: int
    page_size: int


class ClassificationStatItem(BaseModel):
    level: int
    code: str
    name: str
    description: str
    badge_color: str
    is_educational: bool
    document_count: int
    eligible_user_count: int
    updated_at: datetime


class ClassificationUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=64)
    description: str | None = Field(default=None, min_length=5, max_length=1000)


class AnalyticsOverviewResponse(BaseModel):
    total_users: int
    active_users: int
    total_documents: int
    pending_requests: int
    allowed_actions: int
    denied_actions: int
    documents_by_classification: list[dict]
    recent_events: list[AuditLogItem]
    activity_by_user: list[dict]


class AccessTrendPoint(BaseModel):
    date: str
    allow: int
    deny: int


class AccessTrendsResponse(BaseModel):
    days: int
    series: list[AccessTrendPoint]


class SystemSettingsResponse(BaseModel):
    app_name: str
    tagline: str
    session_timeout_minutes: int
    audit_retention_days: int
    max_login_attempts: int
    login_window_minutes: int
    educational_banner: str
    active_policy_version: str
    active_policy_name: str
    active_policy_description: str
    database_engine: str
    environment: str
    updated_at: datetime


class SystemSettingsUpdateRequest(BaseModel):
    app_name: str | None = Field(default=None, min_length=2, max_length=120)
    tagline: str | None = Field(default=None, min_length=3, max_length=255)
    session_timeout_minutes: int | None = Field(default=None, ge=5, le=1440)
    audit_retention_days: int | None = Field(default=None, ge=7, le=3650)
    max_login_attempts: int | None = Field(default=None, ge=3, le=20)
    login_window_minutes: int | None = Field(default=None, ge=1, le=60)
    educational_banner: str | None = Field(default=None, min_length=5, max_length=255)
