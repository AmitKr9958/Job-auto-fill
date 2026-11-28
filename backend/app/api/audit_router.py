"""Audit logs admin router."""

from __future__ import annotations

from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from .. import models, schemas, services
from ..core import dependency
from ..db import session as db_session

router = APIRouter(prefix="", tags=["Admin"])


def get_db():
    yield from db_session.get_db()


def _require_admin(current: dict) -> None:
    if current["user"].role not in ("admin", "superadmin"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin role required")


@router.get("")
def list_audit(current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    _require_admin(current)
    return db.query(models.AuditLog).filter(models.AuditLog.is_deleted != True).order_by(models.AuditLog.created_at.desc()).limit(200).all()  # noqa: E712


@router.post("")
def create_audit(action: str, entity_type: str, entity_id: int, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    _require_admin(current)
    a = services.audit_create(db, current["user"].id, action, entity_type, entity_id)
    db.commit()
    return a
