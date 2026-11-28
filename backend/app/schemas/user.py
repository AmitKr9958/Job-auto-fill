"""User & authentication schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, EmailStr, Field, field_validator

from .base import BaseResponse


class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8)
    full_name: Optional[str] = None


class UserUpdate(BaseModel):
    email: Optional[EmailStr] = None
    password: Optional[str] = None
    role: Optional[str] = Field(default=None, pattern="^(user|admin|superadmin)$")
    is_active: Optional[bool] = None
    is_email_verified: Optional[bool] = None


class UserRead(BaseModel):
    id: int
    email: str
    role: str
    is_active: bool
    is_email_verified: bool
    created_at: datetime

    class Config:
        from ..db.models.users import User

        from_attributes = True


class UserPublic(BaseModel):
    id: int
    email: str
    full_name: Optional[str] = None
    email_verified_at: Optional[datetime] = None

    class Config:
        from ..db.models.users import User

        from_attributes = True


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserPublic


class TokenPayload(BaseModel):
    sub: Optional[int] = None
    type: str
    exp: datetime
