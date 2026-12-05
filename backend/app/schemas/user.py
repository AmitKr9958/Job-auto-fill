"""User & authentication schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


def _validate_bcrypt_password(v: str) -> str:
    if len(v.encode("utf-8")) > 72:
        raise ValueError("Password must be at most 72 bytes")
    return v


class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)
    full_name: Optional[str] = Field(default=None, max_length=255)

    @field_validator("password")
    @classmethod
    def check_password_bytes(cls, v: str) -> str:
        return _validate_bcrypt_password(v)


class UserUpdate(BaseModel):
    email: Optional[EmailStr] = None
    password: Optional[str] = Field(default=None, min_length=8, max_length=72)
    role: Optional[str] = Field(default=None, pattern="^(user|admin|superadmin)$")
    is_active: Optional[bool] = None
    is_email_verified: Optional[bool] = None

    @field_validator("password")
    @classmethod
    def check_password_bytes(cls, v: Optional[str]) -> Optional[str]:
        if v is not None:
            return _validate_bcrypt_password(v)
        return v


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=72)
    new_password: str = Field(min_length=8, max_length=72)

    @field_validator("new_password")
    @classmethod
    def check_new_password_bytes(cls, v: str) -> str:
        return _validate_bcrypt_password(v)


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=10, max_length=2048)
    new_password: str = Field(min_length=8, max_length=72)

    @field_validator("new_password")
    @classmethod
    def check_reset_password_bytes(cls, v: str) -> str:
        return _validate_bcrypt_password(v)


class VerifyEmailConfirmRequest(BaseModel):
    token: str = Field(min_length=10, max_length=2048)


class UserRead(BaseModel):
    id: int
    email: str
    role: str
    is_active: bool
    is_email_verified: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class UserPublic(BaseModel):
    id: int
    email: str
    full_name: Optional[str] = None
    is_email_verified: bool = True
    email_verified_at: Optional[datetime] = None
    role: str = "user"

    model_config = ConfigDict(from_attributes=True)


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserPublic


class TokenPayload(BaseModel):
    sub: Optional[int] = None
    type: str
    exp: datetime
