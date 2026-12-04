"""Authentication, password hashing, and policy exceptions."""

from __future__ import annotations

import logging
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional

import jwt
from jwt import InvalidTokenError
from passlib.context import CryptContext
from pydantic import BaseModel

from ..config import settings

logger = logging.getLogger("jobpilot.pro")

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


class PolicyViolation(Exception):
    """Raised when an automated action is blocked by a configured policy."""


class TokenPayload(BaseModel):
    sub: Optional[str] = None
    exp: datetime
    type: str


def hash_password(plain: str) -> str:
    return pwd_context.hash(plain)


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return pwd_context.verify(plain, hashed)
    except (ValueError, TypeError):
        return False


def create_access_token(user_id: int, expires_delta: Optional[timedelta] = None) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "type": "access",
        "exp": now + (expires_delta or timedelta(minutes=30)),
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def decode_token(token: str) -> Optional[TokenPayload]:
    try:
        decoded = jwt.decode(
            token,
            settings.SECRET_KEY,
            algorithms=[settings.ALGORITHM],
            options={"require": ["exp", "sub", "type"]},
        )
        return TokenPayload(**decoded)
    except (InvalidTokenError, TypeError, ValueError):
        return None


def generate_secure_secret(length: int = 48) -> str:
    return secrets.token_urlsafe(length)
