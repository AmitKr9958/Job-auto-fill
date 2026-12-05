"""Company schemas."""

from datetime import datetime
from typing import Optional

from urllib.parse import urlsplit
from pydantic import BaseModel, Field, ConfigDict, field_validator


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


class CompanyCreate(BaseModel):
    name: str
    industry: Optional[str] = None
    website: Optional[str] = None
    founded_year: Optional[int] = None
    company_size: Optional[str] = None
    description: Optional[str] = None
    hq_location: Optional[str] = None
    tech_stack: Optional[str] = None
    career_page_url: Optional[str] = None

    _check_urls = field_validator("website", "career_page_url", mode="before")(_validate_http_url)


class CompanyUpdate(BaseModel):
    name: Optional[str] = None
    industry: Optional[str] = None
    website: Optional[str] = None
    founded_year: Optional[int] = None
    company_size: Optional[str] = None
    description: Optional[str] = None
    hq_location: Optional[str] = None
    tech_stack: Optional[str] = None
    career_page_url: Optional[str] = None

    _check_urls = field_validator("website", "career_page_url", mode="before")(_validate_http_url)


class CompanyRead(BaseModel):
    id: int
    name: str
    industry: Optional[str] = None
    website: Optional[str] = None
    founded_year: Optional[int] = None
    company_size: Optional[str] = None
    description: Optional[str] = None
    hq_location: Optional[str] = None
    tech_stack: Optional[str] = None
    career_page_url: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)

