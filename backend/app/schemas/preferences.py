"""CandidatePreferences schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field

from .base import BaseResponse


class PreferencesUpdate(BaseModel):
    max_job_age_days: Optional[int] = Field(default=None, ge=1, le=30)
    remote_allowed: Optional[bool] = None
    min_salary: Optional[int] = None
    max_salary: Optional[int] = None
    min_experience: Optional[int] = None
    max_experience: Optional[int] = None
    preferred_locations: Optional[str] = None
    employment_types: Optional[str] = None
    required_skills: Optional[str] = None
    company_exclusions: Optional[str] = None
    industry_exclusions: Optional[str] = None
    required_technologies: Optional[str] = None
    seniority: Optional[str] = None
    auto_apply: Optional[bool] = None
    max_applications_per_run: Optional[int] = Field(default=None, ge=1, le=50)
    max_applications_per_day: Optional[int] = Field(default=None, ge=1, le=100)
    delay_between_applications_seconds: Optional[int] = Field(default=None, ge=0, le=3600)
    pause_on_captcha: Optional[bool] = None
    pause_on_auth: Optional[bool] = None
    approval_required: Optional[bool] = None


class PreferencesRead(BaseModel):
    id: int
    user_id: int
    max_job_age_days: int = 7
    remote_allowed: bool = True
    min_salary: Optional[int] = None
    max_salary: Optional[int] = None
    min_experience: Optional[int] = None
    max_experience: Optional[int] = None
    preferred_locations: str = "Delhi, Gurugram, Noida, Delhi NCR, Remote"
    employment_types: str = "Full Time,Contract,Freelance"
    required_skills: str = "Power BI,DAX,Power Query,M,SQL,T-SQL,data modeling,ETL,dashboard development,reporting automation,analytics,Microsoft Fabric"
    company_exclusions: str = ""
    industry_exclusions: str = ""
    required_technologies: str = "SQL,Power BI,DAX,T-SQL"
    seniority: str = ""
    auto_apply: bool = False
    max_applications_per_run: int = 5
    max_applications_per_day: int = 12
    delay_between_applications_seconds: int = 8
    pause_on_captcha: bool = True
    pause_on_auth: bool = True
    approval_required: bool = True
    target_designations: str = ""
    created_at: datetime
    updated_at: datetime

    class Config:
        from ..db.models.candidate_preferences import CandidatePreferences

        from_attributes = True
