"""Job search-history router."""

from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from .. import models, schemas, services
from ..core import dependency
from ..db import session as db_session

router = APIRouter(prefix="", tags=["Search"])


def get_db():
    yield from db_session.get_db()


@router.get("", response_model=List[schemas.JobSearchHistoryRead])
def list_search_history(current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    return db.query(models.JobSearchHistory).filter(models.JobSearchHistory.user_id == current["user"].id).order_by(models.JobSearchHistory.created_at.desc()).all()  # noqa: E712


@router.post("", response_model=schemas.JobSearchHistoryRead, status_code=status.HTTP_201_CREATED)
def record_search(payload: schemas.JobSearchHistoryCreate, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    from .. import services as svc

    h = svc.search_history_add(db, current["user"].id, payload.query, payload.filters_json, payload.result_count)
    db.commit()
    return h


@router.get("/stats")
def search_stats(current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    from sqlalchemy import func
    total = db.query(func.count(models.JobSearchHistory.id)).filter(models.JobSearchHistory.user_id == current["user"].id).scalar() or 0  # noqa: E712
    return {"user_id": current["user"].id, "searches_this_month": total}
