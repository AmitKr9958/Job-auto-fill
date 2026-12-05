"""Resumes & resume versions schemas."""



from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field, ConfigDict



class ResumeCreate(BaseModel):
    title: str = Field(default="Untitled Resume", min_length=1, max_length=255)
    file_path: str = Field(min_length=1, max_length=1024)
    file_type: Literal["pdf", "docx", "txt"] = "pdf"


class ResumeUpdate(BaseModel):
    title: Optional[str] = None
    file_path: Optional[str] = None
    export_path: Optional[str] = None
    word_count: Optional[int] = None
    keyword_coverage: Optional[float] = Field(default=None, ge=0, le=1)


class ResumeRead(BaseModel):
    id: int
    user_id: int
    title: str
    file_path: str
    file_type: str
    mime_type: Optional[str] = None
    status: str = "ready"
    word_count: Optional[int] = None
    keyword_coverage: Optional[float] = None
    is_master: bool = True
    export_path: Optional[str] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)



class ResumeVersionCreate(BaseModel):
    version_name: str = "v1"
    content: str
    content_json: Optional[str] = None
    generated_from_job_id: Optional[int] = None
    keyword_coverage: Optional[float] = Field(default=None, ge=0, le=1)


class ResumeVersionRead(BaseModel):
    id: int
    resume_id: int
    version_name: str
    content: str
    content_json: Optional[str] = None
    generated_from_job_id: Optional[int] = None
    keyword_coverage: Optional[float] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)

