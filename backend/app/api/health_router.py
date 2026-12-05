"""Health / readiness router."""

from __future__ import annotations

import time
from datetime import datetime, timezone
from fastapi import APIRouter, Depends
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
        "database": "ok" if pg else "unavailable",
        "redis": "ok" if rl_mode == "redis" else "unavailable (optional)",
        "rate_limit_backend": rl_mode,
        "scheduler_running": scheduler_svc.is_running(),
        "uptime_seconds": int(time.monotonic() - _STARTED_AT),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
