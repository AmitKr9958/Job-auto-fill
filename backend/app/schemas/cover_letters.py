"""Cover letters schemas."""

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field, ConfigDict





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

    model_config = ConfigDict(from_attributes=True)

