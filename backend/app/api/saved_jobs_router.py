"""Per-user saved jobs (bookmarks).

Saving a job is intentionally separate from tracking an application: a user may
bookmark many jobs before deciding which ones deserve an application record.
All queries are scoped by ``user_id``; the composite uniqueness constraint makes
the same job saveable by different users without leaking bookmarks.
"""

from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from .. import models, schemas, services
from ..core import dependency
from ..db.session import get_db

router = APIRouter(prefix="", tags=["Saved Jobs"])


@router.get("", response_model=schemas.Paginated[schemas.SavedJobRead])
def list_saved_jobs(
    page: int = Query(1, ge=1),
    page_size: int = Query(100, ge=1, le=200),
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    base_q = (
        db.query(models.SavedJob)
        .join(models.Job, models.Job.id == models.SavedJob.job_id)
        .filter(
            models.SavedJob.user_id == current["user"].id,
            models.SavedJob.is_deleted != True,  # noqa: E712
            models.Job.is_deleted != True,  # noqa: E712
        )
    )
    total = base_q.count()
    items = (
        base_q.options(joinedload(models.SavedJob.job).joinedload(models.Job.company))
        .order_by(models.SavedJob.saved_at.desc(), models.SavedJob.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": [schemas.SavedJobRead.model_validate(item) for item in items],
    }


@router.post("", response_model=schemas.SavedJobRead, status_code=status.HTTP_201_CREATED)
def save_job(
    payload: schemas.SavedJobCreate,
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    job = services.job.get_by_id(db, payload.job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found")

    existing = (
        db.query(models.SavedJob)
        .filter(
            models.SavedJob.user_id == current["user"].id,
            models.SavedJob.job_id == payload.job_id,
        )
        .first()
    )
    if existing is not None:
        if getattr(existing, "is_deleted", False):
            existing.is_deleted = False
            existing.deleted_at = None
            existing.notes = payload.notes if payload.notes is not None else existing.notes
            existing.saved_at = date.today()
            db.commit()
            db.refresh(existing)
            return existing
        raise HTTPException(status_code=409, detail="Job is already saved")

    saved = models.SavedJob(
        user_id=current["user"].id,
        job_id=payload.job_id,
        notes=payload.notes,
        saved_at=date.today(),
    )
    db.add(saved)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Job is already saved") from None
    db.refresh(saved)
    return saved


@router.delete("/{job_id}", status_code=status.HTTP_204_NO_CONTENT)
def unsave_job(
    job_id: int,
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    saved = (
        db.query(models.SavedJob)
        .filter(
            models.SavedJob.user_id == current["user"].id,
            models.SavedJob.job_id == job_id,
            models.SavedJob.is_deleted != True,  # noqa: E712
        )
        .first()
    )
    if saved is None:
        raise HTTPException(status_code=404, detail="Saved job not found")
    saved.soft_delete()
    db.commit()
    return None
