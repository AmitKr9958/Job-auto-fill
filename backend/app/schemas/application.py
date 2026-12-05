"""Application & application sub-entity schemas."""

from datetime import date, datetime



from typing import Literal, Optional
from urllib.parse import urlsplit

from pydantic import BaseModel, Field, ConfigDict, field_validator

ApplicationStatus = Literal[
    "Saved",
    "Interested",
    "Review Required",
    "Applied",
    "Screening",
    "Interview",
    "Assessment",
    "Offer",
    "Rejected",
    "Withdrawn",
    "Pending",
    "Failed",
    "Expired",
]


def _validate_app_url(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    parsed = urlsplit(cleaned)
    if parsed.scheme.lower() not in {"http", "https"} or not parsed.netloc:
        raise ValueError("application_url must use http:// or https://")
    return cleaned


class ApplicationCreate(BaseModel):
    job_id: int
    application_url: Optional[str] = Field(default=None, max_length=2048)
    confirmation_id: Optional[str] = Field(default=None, max_length=255)
    status: ApplicationStatus = "Review Required"
    reviewed: bool = False
    notes: Optional[str] = Field(default=None, max_length=10000)
    reminder_at: Optional[datetime] = None
    reminder_note: Optional[str] = Field(default=None, max_length=500)

    @field_validator("application_url")
    @classmethod
    def check_url(cls, v: Optional[str]) -> Optional[str]:
        return _validate_app_url(v)


class ApplicationUpdate(BaseModel):
    application_url: Optional[str] = Field(default=None, max_length=2048)
    confirmation_id: Optional[str] = Field(default=None, max_length=255)
    status: Optional[ApplicationStatus] = None
    reviewed: Optional[bool] = None
    notes: Optional[str] = Field(default=None, max_length=10000)
    reminder_at: Optional[datetime] = None
    reminder_note: Optional[str] = Field(default=None, max_length=500)

    @field_validator("application_url")
    @classmethod
    def check_url(cls, v: Optional[str]) -> Optional[str]:
        return _validate_app_url(v)


class ApplicationRead(BaseModel):
    id: int
    user_id: int
    job_id: int
    job_title: Optional[str] = None
    job_company: Optional[str] = None
    resume_filename: Optional[str] = None
    application_url: Optional[str] = None
    confirmation_id: Optional[str] = None
    status: str = "Review Required"
    submission_date: Optional[date] = None
    reviewed: bool = False
    notes: Optional[str] = None
    reminder_at: Optional[datetime] = None
    reminder_note: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)



class ApplicationEventRead(BaseModel):
    id: int
    application_id: int
    event_type: str
    payload: Optional[str] = None
    occurred_at: Optional[date] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)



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

    model_config = ConfigDict(from_attributes=True)

