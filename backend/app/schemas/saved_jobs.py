"""Saved-job (bookmark) schemas."""

from __future__ import annotations

from datetime import date
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field

from .job import JobRead


class SavedJobCreate(BaseModel):
    job_id: int = Field(ge=1)
    notes: Optional[str] = Field(default=None, max_length=5000)


class SavedJobRead(BaseModel):
    id: int
    user_id: int
    job_id: int
    notes: Optional[str] = None
    saved_at: Optional[date] = None
    job: Optional[JobRead] = None

    model_config = ConfigDict(from_attributes=True)
