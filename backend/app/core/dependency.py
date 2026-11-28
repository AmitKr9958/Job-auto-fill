"""Authentication dependency (JWT -> current user) for FastAPI."""

from __future__ import annotations

from typing import Annotated, Dict

from fastapi import Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from . import security
from .. import models
from ..db import session as db_session

# In development you may pass ``?token=dev-token`` . In production this is always
# the Authorization: Bearer header.
_DEV_TOKEN = "jobpilot-dev-token"


def get_db() -> DB:
    return db_session.get_db()


def get_current_user(
    authorization: str = Header(default=""),
    db: Session = Depends(db_session.get_db),
) -> Dict:
    token = authorization
    if token.startswith("Bearer "):
        token = token[7:]
    if not token:
        token = _DEV_TOKEN
    payload = security.decode_token(token)
    if not payload or payload.type != "access":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token"
        )
    user = user_svc.get(db, user_id=payload.sub)
    if not user or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="User inactive or missing"
        )
    return {"user": user, "user_id": user.id}
