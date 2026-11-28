"""UserProfile schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field, field_validator

from .base import BaseResponse, Paginated

from datetime import datetime


class UserProfileCreate(BaseModel):
    full_name: str
    email: Optional[str] = None
    phone: Optional[str] = None
    location: Optional[str] = None
    linkedin_url: Optional[str] = None
    portfolio_url: Optional[str] = None
    headline: Optional[str] = None
    total_experience_years: Optional[int] = None
    relevant_experience_years: Optional[int] = None
    timezone: Optional[str] = None
    bio_summary: Optional[str] = None
    avatar_url: Optional[str] = None


class UserProfileUpdate(BaseModel):
    full_name: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    location: Optional[str] = None
    linkedin_url: Optional[str] = None
    portfolio_url: Optional[str] = None
    headline: Optional[str] = None
    total_experience_years: Optional[int] = None
    relevant_experience_years: Optional[int] = None
    timezone: Optional[str] = None
    bio_summary: Optional[str] = None
    avatar_url: Optional[str] = None

    @field_validator("linkedin_url", "portfolio_url", mode="before")
    @classmethod
    def trim_optional_urls(cls, v):
        return v.strip() if isinstance(v, str) else v


class UserProfileRead(BaseModel):
    id: int
    user_id: int
    full_name: str
    email: Optional[str] = None
    phone: Optional[str] = None
    location: Optional[str] = None
    linkedin_url: Optional[str] = None
    portfolio_url: Optional[str] = None
    headline: Optional[str] = None
    total_experience_years: Optional[int] = None
    relevant_experience_years: Optional[int] = None
    timezone: Optional[str] = None
    bio_summary: Optional[str] = None
    avatar_url: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from ..db.models.user_profiles import UserProfile

        from_attributes = True
