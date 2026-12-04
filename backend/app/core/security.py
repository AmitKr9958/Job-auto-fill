"""Authentication, password hashing, policy exceptions."""

from __future__ import annotations

import logging
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

import jwt
from passlib.context import CryptContext
from pydantic import BaseModel

from ..config import settings

logger = logging.getLogger("jobpilot.pro")

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


class PolicyViolation(Exception):
    """Raised when an automated action is blocked by a configured policy (CAPTCHA,
    auth wall, availability, human-review gate, etc.)."""


class TokenPayload(BaseModel):
    sub: Optional[str] = None  # user id (string, per JWT spec)
    exp: datetime
    type: str  # "access" | "refresh"


def hash_password(plain: str) -> str:
    return pwd_context.hash(plain)


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return pwd_context.verify(plain, hashed)
    except ValueError:
        return False


def create_access_token(user_id: int, expires_delta: Optional[timedelta] = None) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "type": "access",
        "iat": now,
        # NOTE: no `nbf`. Emitting nbf=now makes PyJWT reject a just-issued
        # token when the clock second boundary lands between encode/decode.
        "jti": uuid.uuid4().hex,
        "exp": now
        + (expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)),
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def decode_token(token: str) -> Optional[TokenPayload]:
    try:
        decoded = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        return TokenPayload(**decoded)
    except jwt.PyJWTError:
        return None


def generate_secure_secret(length: int = 48) -> str:
    return secrets.token_urlsafe(length)
