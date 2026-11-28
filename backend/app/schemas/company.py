"""Company schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel

from .base import BaseResponse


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

    class Config:
        from ..db.models.companies import Company

        from_attributes = True
