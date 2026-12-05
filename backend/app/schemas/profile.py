"""UserProfile schemas."""
from datetime import datetime
from typing import Optional



from urllib.parse import urlsplit

from pydantic import BaseModel, Field, field_validator, ConfigDict

from .base import BaseResponse, Paginated


def _validate_http_url(v: Optional[str]) -> Optional[str]:
    if v is None:
        return None
    s = v.strip()
    if not s:
        return None
    parsed = urlsplit(s)
    if parsed.scheme.lower() not in {"http", "https"} or not parsed.netloc:
        raise ValueError("URL must use http:// or https://")
    return s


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

    @field_validator("linkedin_url", "portfolio_url", "avatar_url", mode="before")
    @classmethod
    def check_urls(cls, v):
        return _validate_http_url(v) if isinstance(v, str) or v is None else v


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

    @field_validator("linkedin_url", "portfolio_url", "avatar_url", mode="before")
    @classmethod
    def trim_optional_urls(cls, v):
        return _validate_http_url(v) if isinstance(v, str) or v is None else v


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
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)
