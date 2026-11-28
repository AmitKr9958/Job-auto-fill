"""WorkExperience & Education schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field

from .base import BaseResponse


class WorkExperienceCreate(BaseModel):
    company: str
    designation: str
    location: Optional[str] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    current: bool = False
    responsibilities: Optional[str] = None
    achievements: Optional[str] = None
    description: Optional[str] = None


class WorkExperienceUpdate(BaseModel):
    company: Optional[str] = None
    designation: Optional[str] = None
    location: Optional[str] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    current: Optional[bool] = None
    responsibilities: Optional[str] = None
    achievements: Optional[str] = None
    description: Optional[str] = None


class WorkExperienceRead(BaseModel):
    id: int
    user_id: int
    company: str
    designation: str
    location: Optional[str] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    current: bool = False
    responsibilities: Optional[str] = None
    achievements: Optional[str] = None
    description: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from ..db.models.work_experience import WorkExperience

        from_attributes = True


class EducationCreate(BaseModel):
    school: str
    degree: str
    field_of_study: Optional[str] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    gpa: Optional[float] = None
    description: Optional[str] = None
    is_ged_or_hsd: bool = False


class EducationUpdate(BaseModel):
    school: Optional[str] = None
    degree: Optional[str] = None
    field_of_study: Optional[str] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    gpa: Optional[float] = None
    description: Optional[str] = None
    is_ged_or_hsd: Optional[bool] = None


class EducationRead(BaseModel):
    id: int
    user_id: int
    school: str
    degree: str
    field_of_study: Optional[str] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    gpa: Optional[float] = None
    description: Optional[str] = None
    is_ged_or_hsd: bool = False
    created_at: datetime
    updated_at: datetime

    class Config:
        from ..db.models.education import Education

        from_attributes = True
