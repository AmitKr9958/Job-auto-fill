"""Notifications router."""

from __future__ import annotations

from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from .. import models, schemas, services
from ..core import dependency
from ..db import session as db_session

router = APIRouter(prefix="", tags=["Notifications"])


def get_db():
    yield from db_session.get_db()


@router.get("", response_model=List[schemas.NotificationRead])
def list_notifications(current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    return services.notification_list(db, current["user"].id)


@router.post("/pref", response_model=schemas.NotificationPreferenceRead)
def set_preference(payload: schemas.NotificationPreferenceCreate, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    np = services.notification_preference_upsert(db, current["user"].id, payload.channel, payload.is_enabled, payload.frequency)
    db.commit()
    return np


@router.put("/pref/{channel}")
def update_preference(channel: str, payload: schemas.NotificationPreferenceUpdate, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    np = services.notification_preference_upsert(db, current["user"].id, channel, payload.is_enabled, payload.frequency)
    db.commit()
    return np
