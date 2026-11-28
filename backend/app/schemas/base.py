"""Shared Pydantic responses & errors."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Generic, List, TypeVar

from pydantic import BaseModel, Field

T = TypeVar("T")


class BaseResponse(BaseModel):
    success: bool = True
    message: str = "ok"


class Paginated(BaseModel, Generic[T]):
    total: int
    page: int
    page_size: int
    items: List[T]


class ErrorDetail(BaseModel):
    code: str
    message: str
    details: Any = None


class AuditEntry(BaseModel):
    id: int
    user_id: int | None
    action: str
    entity_type: str
    entity_id: int
    ip_address: str | None
    created_at: datetime

    class Config:
        from ..db.models.audit_logs import AuditLog

        from_attributes = True
