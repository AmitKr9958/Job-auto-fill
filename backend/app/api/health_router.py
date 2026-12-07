"""Health / liveness / readiness router."""

from __future__ import annotations

import time
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, Response, status
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..core import rate_limit
from ..db import session as db_session
from ..services import scheduler as scheduler_svc

router = APIRouter(prefix="/api/v1", tags=["System"])
_STARTED_AT = time.monotonic()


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
    rl_mode = rate_limit.backend_mode()
    return {
        "service": cfg.settings.PROJECT_NAME,
        "version": cfg.settings.VERSION,
        "app_status": "ok",
        "readiness": "ready" if pg else "degraded",
        "database": "ok" if pg else "unavailable",
        "redis": "ok" if rl_mode == "redis" else "unavailable (optional)",
        "rate_limit_backend": rl_mode,
        "scheduler_running": scheduler_svc.is_running(),
        "uptime_seconds": int(time.monotonic() - _STARTED_AT),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@router.get("/ready")
def readiness(response: Response, db: Session = Depends(db_session.get_db)):
    """Readiness probe distinguishing process liveness from database readiness."""
    from .. import config as cfg

    pg = _db_ok(db)
    payload = {
        "service": cfg.settings.PROJECT_NAME,
        "version": cfg.settings.VERSION,
        "status": "ready" if pg else "not_ready",
        "database": "ok" if pg else "unavailable",
        "rate_limit_backend": rate_limit.backend_mode(),
        "scheduler_running": scheduler_svc.is_running(),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    if not pg:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    return payload
