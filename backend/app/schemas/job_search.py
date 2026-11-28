"""Schemas for job discovery search + filters (advanced job search)."""

from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field


class JobSearch(BaseModel):
    """Job discovery search + advanced filters (derived from the spec's
    Search by ... capabilities). Every field is optional."""
    keywords: Optional[str] = None
    title: Optional[str] = None
    company: Optional[str] = None
    industry: Optional[str] = None
    location: Optional[str] = None
    remote: Optional[bool] = None
    on_site: Optional[bool] = None
    hybrid: Optional[bool] = None
    min_experience: Optional[int] = None
    max_experience: Optional[int] = None
    min_salary: Optional[int] = None
    max_salary: Optional[int] = None
    skills: Optional[str] = None
    technology_stack: Optional[str] = None
    employment_type: Optional[str] = None
    posted_after: Optional[str] = None
    company_size: Optional[str] = None
    seniority: Optional[str] = None
    description_keywords: Optional[str] = None

    class Config:
        pass
