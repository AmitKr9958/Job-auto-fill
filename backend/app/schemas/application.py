"""Application & application sub-entity schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field

from .base import BaseResponse


class ApplicationCreate(BaseModel):
    job_id: int
    application_url: Optional[str] = None
    confirmation_id: Optional[str] = None
    status: str = "Review Required"
    reviewed: bool = False
    notes: Optional[str] = None


class ApplicationUpdate(BaseModel):
    application_url: Optional[str] = None
    confirmation_id: Optional[str] = None
    status: Optional[str] = None
    reviewed: Optional[bool] = None
    notes: Optional[str] = None


class ApplicationRead(BaseModel):
    id: int
    user_id: int
    job_id: int
    job_title: Optional[str] = None
    resume_filename: Optional[str] = None
    application_url: Optional[str] = None
    confirmation_id: Optional[str] = None
    status: str = "Review Required"
    submission_date: Optional[str] = None
    reviewed: bool = False
    notes: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from ..db.models.applications import Application

        from_attributes = True


class ApplicationEventRead(BaseModel):
    id: int
    application_id: int
    event_type: str
    payload: Optional[str] = None
    occurred_at: Optional[str] = None
    created_at: datetime

    class Config:
        from ..db.models.application_events import ApplicationEvent

        from_attributes = True


class ApplicationEventCreate(BaseModel):
    event_type: str
    payload: Optional[dict] = None


class ApplicationDocumentRead(BaseModel):
    id: int
    application_id: int
    doc_type: str
    file_name: str
    file_path: str
    mime_type: Optional[str] = None
    is_primary: bool = False
    created_at: datetime

    class Config:
        from ..db.models.application_documents import ApplicationDocument

        from_attributes = True
