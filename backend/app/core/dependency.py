"""Authentication dependency (JWT -> current user) for FastAPI."""

from __future__ import annotations

from typing import Annotated, Dict

from fastapi import Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from . import security
from .. import models
from ..db import session as db_session
from ..services import user as user_svc

# In development you may pass ?token=dev-token. In production this is always the
# Authorization: Bearer ***. Missing credentials are rejected with 401.
_DEV_TOKEN = "jobpilot-dev-token"


def get_db() -> DB:
    return db_session.get_db()


def get_current_user(
    authorization: str = Header(default=""),
    db: Session = Depends(db_session.get_db),
) -> Dict:
    # Missing credentials must always be rejected with 401, even in development.
    if not authorization:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing authorization token",
            headers={"WWW-Authenticate": "Bearer"},
        )
    token = authorization
    if token.startswith("Bearer "):
        token = token[7:]
    payload = security.decode_token(token)
    if payload is None or payload.type != "access":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        )
    # `sub` is a string per JWT spec; normal <=> expected user identifier type.
    try:
        user_id = int(payload.sub)
    except (TypeError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token subject",
            headers={"WWW-Authenticate": "Bearer"},
        ) from None
    user = user_svc.get(db, user_id=user_id)
    if not user or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User inactive or missing",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return {"user": user, "user_id": user.id}


def require_admin(
    current: dict = Depends(get_current_user),
) -> Dict:
    """Require an administrative role for platform-wide write operations."""
    role = (current["user"].role or "").lower()
    if role not in {"admin", "superadmin"}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator role required",
        )
    return current
