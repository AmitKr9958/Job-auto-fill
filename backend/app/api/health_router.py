"""Health / readiness router."""

from __future__ import annotations

from datetime import datetime, timezone
from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..db import session as db_session

router = APIRouter(prefix="/api/v1", tags=["System"])


def _db_ok(db: Session) -> bool:
    try:
        db.execute(text("SELECT 1"))
        return True
    except Exception:
        return False


@router.get("/health")
def health(db: Session = Depends(db_session.get_db)):
    from .. import config as cfg

    pg = _db_ok(db)
    return {
        "service": cfg.settings.PROJECT_NAME,
        "version": cfg.settings.VERSION,
        "environment": cfg.settings.ENVIRONMENT,
        "database": "ok" if pg else "unavailable",
        "redis": "unavailable (optional)",
        "uptime_seconds": 0,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
