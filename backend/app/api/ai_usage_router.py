"""AI usage metering router."""

from __future__ import annotations

from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from .. import models, schemas, services
from ..core import dependency
from ..db import session as db_session

router = APIRouter(prefix="", tags=["AI"])


from ..db.session import get_db


@router.get("", response_model=List[schemas.AIUsageRead])
def list_ai_usage(
    limit: int = Query(100, ge=1, le=500),
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    return (
        db.query(models.AIUsageLog)
        .filter(models.AIUsageLog.user_id == current["user"].id)
        .order_by(models.AIUsageLog.created_at.desc())
        .limit(limit)
        .all()
    )


@router.get("/usage-today", response_model=List[schemas.AIUsageRead])
def usage_today(current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    from datetime import datetime, timezone

    start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    return (
        db.query(models.AIUsageLog)
        .filter(
            models.AIUsageLog.user_id == current["user"].id,
            models.AIUsageLog.created_at >= start,
        )
        .order_by(models.AIUsageLog.created_at.desc())
        .all()
    )
