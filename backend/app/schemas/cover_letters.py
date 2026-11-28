"""Cover letters schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel

from .base import BaseResponse


class CoverLetterCreate(BaseModel):
    job_id: int
    resume_id: Optional[int] = None
    content: str
    version: str = "v1"


class CoverLetterUpdate(BaseModel):
    content: Optional[str] = None
    version: Optional[str] = None


class CoverLetterRead(BaseModel):
    id: int
    user_id: int
    job_id: int
    resume_id: Optional[int] = None
    status: str = "draft"
    content: str
    version: str = "v1"
    generated_at: datetime
    created_at: datetime
    updated_at: datetime

    class Config:
        from ..db.models.cover_letters import CoverLetter

        from_attributes = True
