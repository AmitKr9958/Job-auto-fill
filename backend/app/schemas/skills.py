"""Skills & Certifications schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field

from .base import BaseResponse


class SkillCreate(BaseModel):
    name: str
    category: Optional[str] = None
    proficiency: float = Field(default=3.0, ge=0, le=5)
    is_core: bool = True


class SkillUpdate(BaseModel):
    name: Optional[str] = None
    category: Optional[str] = None
    proficiency: Optional[float] = Field(default=None, ge=0, le=5)
    is_core: Optional[bool] = None


class SkillRead(BaseModel):
    id: int
    user_id: int
    name: str
    category: Optional[str] = None
    proficiency: float = 3.0
    is_core: bool = True
    created_at: datetime
    updated_at: datetime

    class Config:
        from ..db.models.skills import Skill

        from_attributes = True


class CertificationCreate(BaseModel):
    name: str
    issuer: Optional[str] = None
    issue_date: Optional[str] = None
    expiry_date: Optional[str] = None
    credential_url: Optional[str] = None
    description: Optional[str] = None


class CertificationUpdate(BaseModel):
    name: Optional[str] = None
    issuer: Optional[str] = None
    issue_date: Optional[str] = None
    expiry_date: Optional[str] = None
    credential_url: Optional[str] = None
    description: Optional[str] = None


class CertificationRead(BaseModel):
    id: int
    user_id: int
    name: str
    issuer: Optional[str] = None
    issue_date: Optional[str] = None
    expiry_date: Optional[str] = None
    credential_url: Optional[str] = None
    description: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from ..db.models.certifications import Certification

        from_attributes = True
