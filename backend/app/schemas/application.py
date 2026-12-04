"""Application & application sub-entity schemas."""

from datetime import date, datetime



from typing import Literal, Optional

from pydantic import BaseModel, Field, ConfigDict

ApplicationStatus = Literal[
    "Saved",
    "Interested",
    "Review Required",
    "Applied",
    "Interview",
    "Assessment",
    "Offer",
    "Rejected",
    "Withdrawn",
    "Pending",
    "Failed",
    "Expired",
]



class ApplicationCreate(BaseModel):
    job_id: int
    application_url: Optional[str] = None
    confirmation_id: Optional[str] = None
    status: ApplicationStatus = "Review Required"
    reviewed: bool = False
    notes: Optional[str] = None


class ApplicationUpdate(BaseModel):
    application_url: Optional[str] = None
    confirmation_id: Optional[str] = None
    status: Optional[ApplicationStatus] = None
    reviewed: Optional[bool] = None
    notes: Optional[str] = None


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

