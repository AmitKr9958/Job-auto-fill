"""Integrations router."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from .. import models, schemas, services
from ..core import dependency
from ..db import session as db_session

router = APIRouter(prefix="", tags=["Integrations"])


def get_db():
    yield from db_session.get_db()


@router.get("/{platform}")
def get_integration(platform: str, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    i = services.integration_get_by_user_and_platform(db, current["user"].id, platform)
    if not i:
        raise HTTPException(status_code=404, detail="Integration not found")
    return i


@router.put("/{platform}")
def upsert_integration(platform: str, payload: schemas.UserIntegrationCreate, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    i = services.integration_upsert(db, current["user"].id, platform,
                                    access_token=payload.access_token,
                                    refresh_token=payload.refresh_token,
                                    expires_at=payload.expires_at,
                                    is_active=True)
    db.commit()
    return i
