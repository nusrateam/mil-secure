from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field, field_validator


VALID_ROLES = {"SUPER_ADMINISTRATOR", "SECURITY_ADMINISTRATOR", "STAFF", "AUDITOR"}


class UserCreateRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    username: str = Field(..., min_length=3, max_length=64, pattern=r"^[a-zA-Z0-9._-]+$")
    department: str = Field(default="Axborot xavfsizligi bo‘limi", min_length=2, max_length=120)
    password: str = Field(..., min_length=8, max_length=128)
    role: Literal["SUPER_ADMINISTRATOR", "SECURITY_ADMINISTRATOR", "STAFF", "AUDITOR"] = "STAFF"
    clearance_level: int = Field(default=1, ge=1, le=4)
    is_active: bool = True


class UserUpdateRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    department: str | None = Field(default=None, min_length=2, max_length=120)
    password: str | None = Field(default=None, min_length=8, max_length=128)
    role: Literal["SUPER_ADMINISTRATOR", "SECURITY_ADMINISTRATOR", "STAFF", "AUDITOR"] | None = None
    clearance_level: int | None = Field(default=None, ge=1, le=4)
    is_active: bool | None = None

    @field_validator("clearance_level")
    @classmethod
    def check_clearance(cls, v: int | None) -> int | None:
        if v is not None and v not in (1, 2, 3, 4):
            raise ValueError("Ruxsat darajasi 1 dan 4 gacha bo‘lishi kerak.")
        return v


class UserStatusUpdateRequest(BaseModel):
    is_active: bool


class UserListItem(BaseModel):
    id: int
    full_name: str
    username: str
    department: str
    role: str
    clearance_level: int
    is_active: bool
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class PaginatedUsersResponse(BaseModel):
    items: list[UserListItem]
    total: int
    page: int
    page_size: int
