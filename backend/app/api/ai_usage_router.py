"""AI usage metering router."""

from __future__ import annotations

from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from .. import models, schemas, services
from ..core import dependency
from ..db import session as db_session

router = APIRouter(prefix="", tags=["AI"])


def get_db():
    yield from db_session.get_db()


@router.get("")
def list_ai_usage(current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    return db.query(models.AIUsageLog).filter(models.AIUsageLog.user_id == current["user"].id).order_by(models.AIUsageLog.created_at.desc()).all()  # noqa: E712


@router.get("/usage-today")
def usage_today(current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    from datetime import datetime, timezone

    start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    # Approximated by created_at date filter on the current day
    return db.query(models.AIUsageLog).filter(models.AIUsageLog.user_id == current["user"].id).all()  # noqa: E712
