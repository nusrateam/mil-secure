from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field


class DocumentCreateRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    description: str = Field(..., min_length=3, max_length=1000)
    classification_level: int = Field(..., ge=1, le=4)
    content: str = Field(..., min_length=1, max_length=50000)
    status: Literal["ACTIVE", "DRAFT", "ARCHIVED"] = "ACTIVE"


class DocumentUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=200)
    description: str | None = Field(default=None, min_length=3, max_length=1000)
    classification_level: int | None = Field(default=None, ge=1, le=4)
    content: str | None = Field(default=None, min_length=1, max_length=50000)
    status: Literal["ACTIVE", "DRAFT", "ARCHIVED"] | None = None


class DocumentOwnerSummary(BaseModel):
    id: int
    full_name: str
    username: str


class DocumentListItem(BaseModel):
    """Metadata only — NEVER exposes protected content."""

    id: int
    title: str
    description: str
    classification_level: int
    classification_name: str
    owner_id: int
    owner_name: str
    status: str
    created_at: datetime
    updated_at: datetime


class PaginatedDocumentsResponse(BaseModel):
    items: list[DocumentListItem]
    total: int
    page: int
    page_size: int


class DocumentDetailResponse(BaseModel):
    id: int
    title: str
    description: str
    classification_level: int
    classification_name: str
    owner_id: int
    owner_name: str
    status: str
    content: str
    created_at: datetime
    updated_at: datetime
    mac_decision: str
    policy_version: str


class AccessRequestCreate(BaseModel):
    document_id: int = Field(..., gt=0)
    requested_action: Literal["READ", "WRITE"] = "READ"
    reason: str = Field(..., min_length=5, max_length=1000)


class AccessRequestReview(BaseModel):
    review_note: str | None = Field(default=None, max_length=1000)


class AccessRequestItem(BaseModel):
    id: int
    requester_id: int
    requester_name: str
    requester_username: str
    requester_clearance: int
    document_id: int
    document_title: str
    document_classification: int
    requested_action: str
    reason: str
    status: str
    reviewed_by: int | None
    reviewer_name: str | None
    review_note: str | None
    reviewed_at: datetime | None
    created_at: datetime
    updated_at: datetime


class PaginatedAccessRequestsResponse(BaseModel):
    items: list[AccessRequestItem]
    total: int
    page: int
    page_size: int


class MACEvaluateRequest(BaseModel):
    user_id: int = Field(..., gt=0)
    document_id: int = Field(..., gt=0)
    action: Literal["READ", "WRITE"]


class MACEvaluateResponse(BaseModel):
    decision: Literal["ALLOW", "DENY"]
    allowed: bool
    action: str
    rule_evaluated: str
    reason: str
    subject_id: int
    subject_username: str
    subject_full_name: str
    subject_clearance: int
    object_id: int
    object_title: str
    object_classification: int
    policy_version: str
    timestamp: datetime
    audit_id: int | None


class MACSimulatorOptionUser(BaseModel):
    id: int
    full_name: str
    username: str
    clearance_level: int
    is_active: bool


class MACSimulatorOptionDocument(BaseModel):
    id: int
    title: str
    classification_level: int


class MACSimulatorOptionsResponse(BaseModel):
    users: list[MACSimulatorOptionUser]
    documents: list[MACSimulatorOptionDocument]
