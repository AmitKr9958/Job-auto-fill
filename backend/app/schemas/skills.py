"""Skills & Certifications schemas."""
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

    model_config = ConfigDict(from_attributes=True)



class CertificationCreate(BaseModel):
    name: str
    issuer: Optional[str] = None
    issue_date: Optional[str] = None
    expiry_date: Optional[str] = None
    credential_url: Optional[str] = None
    description: Optional[str] = None

    _check_url = field_validator("credential_url", mode="before")(_validate_http_url)


class CertificationUpdate(BaseModel):
    name: Optional[str] = None
    issuer: Optional[str] = None
    issue_date: Optional[str] = None
    expiry_date: Optional[str] = None
    credential_url: Optional[str] = None
    description: Optional[str] = None

    _check_url = field_validator("credential_url", mode="before")(_validate_http_url)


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

    model_config = ConfigDict(from_attributes=True)

