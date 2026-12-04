"""Jobs & job-matching schemas (the heart of the discovery + scoring API)."""



from datetime import date, datetime
from .base import BaseResponse
from typing import Optional
from pydantic import BaseModel, Field, ConfigDict



class JobCreate(BaseModel):
    company_id: Optional[int] = None
    company_name: Optional[str] = None
    source: str
    extern_id: Optional[str] = None
    title: str
    location: Optional[str] = None
    remote_allowed: bool = False
    employment_type: Optional[str] = None
    salary_range: Optional[str] = None
    experience_min: Optional[int] = None
    experience_max: Optional[int] = None
    seniority: Optional[str] = None
    job_description: Optional[str] = None
    url: str
    career_url: Optional[str] = None
    posted_date: Optional[str] = None
    expires_date: Optional[str] = None
    job_status: str = "active"
    metadata_json: Optional[str] = None  # raw source payload for later re-fetch


class JobUpdate(BaseModel):
    title: Optional[str] = None
    location: Optional[str] = None
    remote_allowed: Optional[bool] = None
    employment_type: Optional[str] = None
    salary_range: Optional[str] = None
    experience_min: Optional[int] = None
    experience_max: Optional[int] = None
    seniority: Optional[str] = None
    job_description: Optional[str] = None
    url: Optional[str] = None
    career_url: Optional[str] = None
    posted_date: Optional[str] = None
    expires_date: Optional[str] = None
    job_status: Optional[str] = None
    source_reviewed: Optional[bool] = None


class JobRead(BaseModel):
    id: int
    extern_id: Optional[str] = None
    company_id: Optional[int] = None
    company_name: Optional[str] = None
    source: str
    title: str
    location: Optional[str] = None
    remote_allowed: bool
    employment_type: Optional[str] = None
    salary_range: Optional[str] = None
    experience_min: Optional[int] = None
    experience_max: Optional[int] = None
    seniority: Optional[str] = None
    job_description: Optional[str] = None
    url: str
    career_url: Optional[str] = None
    posted_date: Optional[date] = None
    expires_date: Optional[date] = None
    job_status: str = "active"
    source_reviewed: bool = False
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)



class JobList(BaseModel):
    total: int
    page: int
    page_size: int
    items: list[JobRead]


class MatchScoreRead(BaseModel):
    skills_match: float
    experience_match: float
    responsibilities_match: float
    designation_match: float
    industry_match: float
    location_match: float
    compensation_match: float
    career_growth_match: float
    education_match: float = 0.0
    skills_matched: Optional[str] = None
    skills_missing: Optional[str] = None
    missing_optional_skills: Optional[str] = None
    rationale: Optional[str] = None
    recommendation: Optional[str] = None
    weighting_version: str = "default_v1"


class JobMatchRead(BaseModel):
    job_id: int
    user_id: int
    match_score: float
    match_percent: float
    subscores: MatchScoreRead
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)



class MatchResult(JobMatchRead):
    job: Optional[JobRead] = None
    explanation: Optional[str] = None


class JobBulkCreate(BaseModel):
    jobs: list[JobCreate]


class JobSearch(BaseModel):
    """Search request body (all fields optional)."""
    keywords: Optional[str] = None
    location: Optional[str] = None
    remote: Optional[bool] = None
    employment_type: Optional[str] = None
    min_experience: Optional[int] = None
    max_experience: Optional[int] = None
    min_salary: Optional[float] = None
    max_salary: Optional[float] = None
    seniority: Optional[str] = None


class JobDeleted(BaseResponse):
    id: int
    is_deleted: bool


class JobDiscoverIn(BaseModel):
    """Request a live pull from the configured public job sources."""

    keywords: str = Field(default="", max_length=200)
    location: str = Field(default="", max_length=200)
    sources: list[str] = Field(
        default_factory=lambda: ["arbeitnow", "remotive"],
        max_length=5,
    )
    limit: int = Field(default=50, ge=1, le=100)


class JobDiscoverOut(BaseModel):
    jobs: list[JobRead]
    created: int
    existing: int
    unavailable: list[dict[str, str]] = Field(default_factory=list)
    sources: dict[str, int] = Field(default_factory=dict)
    attribution: list[str] = Field(default_factory=list)
