"""Notifications router."""

from __future__ import annotations

from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from .. import models, schemas, services
from ..core import dependency
from ..db import session as db_session

router = APIRouter(prefix="", tags=["Notifications"])


from ..db.session import get_db


@router.get("", response_model=List[schemas.NotificationRead])
def list_notifications(current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    return services.notification_list(db, current["user"].id)


@router.post("/pref", response_model=schemas.NotificationPreferenceRead)
def set_preference(payload: schemas.NotificationPreferenceCreate, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    np = services.notification_preference_upsert(db, current["user"].id, payload.channel, payload.is_enabled, payload.frequency)
    db.commit()
    return np


@router.get("/pref", response_model=List[schemas.NotificationPreferenceRead])
def list_preferences(
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    return services.system_services.notification_prefs_list(db, current["user"].id)


@router.put("/pref/{channel}", response_model=schemas.NotificationPreferenceRead)
def update_preference(channel: str, payload: schemas.NotificationPreferenceUpdate, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    clean_channel = channel.strip().lower()
    if clean_channel not in {"in_app", "email"}:
        raise HTTPException(status_code=422, detail="Unsupported notification channel")
    np = services.notification_preference_upsert(db, current["user"].id, clean_channel, payload.is_enabled, payload.frequency)
    db.commit()
    db.refresh(np)
    return np


@router.post("/{notif_id}/read", response_model=schemas.NotificationRead)
def mark_notification_read(
    notif_id: int,
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    n = services.notification_mark_read(db, current["user"].id, notif_id)
    if n is None:
        raise HTTPException(status_code=404, detail="Notification not found")
    db.commit()
    db.refresh(n)
    return n


@router.post("/read-all")
def mark_all_notifications_read(
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    updated = (
        db.query(models.Notification)
        .filter(
            models.Notification.user_id == current["user"].id,
            models.Notification.is_deleted != True,  # noqa: E712
            models.Notification.is_read == False,  # noqa: E712
        )
        .update({"is_read": True}, synchronize_session=False)
    )
    if updated:
        db.commit()
    return {"marked_read": int(updated)}
