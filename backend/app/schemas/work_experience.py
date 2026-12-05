"""WorkExperience & Education schemas."""
from datetime import date, datetime
from typing import Optional



from pydantic import BaseModel, Field, ConfigDict, field_validator


def _empty_to_none(v):
    if isinstance(v, str) and not v.strip():
        return None
    return v


class WorkExperienceCreate(BaseModel):
    company: str
    designation: str
    location: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    current: bool = False
    responsibilities: Optional[str] = None
    achievements: Optional[str] = None
    description: Optional[str] = None

    _norm_dates = field_validator("start_date", "end_date", mode="before")(_empty_to_none)


class WorkExperienceUpdate(BaseModel):
    company: Optional[str] = None
    designation: Optional[str] = None
    location: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    current: Optional[bool] = None
    responsibilities: Optional[str] = None
    achievements: Optional[str] = None
    description: Optional[str] = None

    _norm_dates = field_validator("start_date", "end_date", mode="before")(_empty_to_none)


class WorkExperienceRead(BaseModel):
    id: int
    user_id: int
    company: str
    designation: str
    location: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    current: bool = False
    responsibilities: Optional[str] = None
    achievements: Optional[str] = None
    description: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)



class EducationCreate(BaseModel):
    school: str
    degree: str
    field_of_study: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    gpa: Optional[float] = None
    description: Optional[str] = None
    is_ged_or_hsd: bool = False

    _norm_dates = field_validator("start_date", "end_date", mode="before")(_empty_to_none)


class EducationUpdate(BaseModel):
    school: Optional[str] = None
    degree: Optional[str] = None
    field_of_study: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    gpa: Optional[float] = None
    description: Optional[str] = None
    is_ged_or_hsd: Optional[bool] = None

    _norm_dates = field_validator("start_date", "end_date", mode="before")(_empty_to_none)


class EducationRead(BaseModel):
    id: int
    user_id: int
    school: str
    degree: str
    field_of_study: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    gpa: Optional[float] = None
    description: Optional[str] = None
    is_ged_or_hsd: bool = False
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)

