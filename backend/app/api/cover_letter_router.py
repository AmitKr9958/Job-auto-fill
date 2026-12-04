"""Cover letters router."""

from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from .. import models, schemas, services
from ..core import dependency
from ..db.session import get_db

logger = logging.getLogger(__name__)
router = APIRouter(prefix="", tags=["Cover Letters"])


def _job_or_404(db: Session, job_id: int) -> models.Job:
    job = services.job.get_by_id(db, job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found")
    return job


@router.get("/me")
def my_cover_letters(
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    return (
        db.query(models.CoverLetter)
        .filter(
            models.CoverLetter.user_id == current["user"].id,
            models.CoverLetter.is_deleted != True,  # noqa: E712
        )
        .order_by(models.CoverLetter.created_at.desc())
        .all()
    )


@router.post("", response_model=schemas.CoverLetterRead, status_code=status.HTTP_201_CREATED)
def create_cover_letter(
    payload: schemas.CoverLetterCreate,
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    _job_or_404(db, payload.job_id)
    letter = services.cover_letter_upsert(
        db, current["user"].id, payload.job_id, payload
    )
    db.commit()
    db.refresh(letter)
    return letter


@router.get("/{job_id}", response_model=schemas.CoverLetterRead)
def get_cover_letter(
    job_id: int,
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    letter = services.cover_letter_get_by_user_and_job(
        db, current["user"].id, job_id
    )
    if not letter:
        raise HTTPException(status_code=404, detail="Cover letter not found")
    return letter


@router.post("/{job_id}/generate", response_model=schemas.CoverLetterRead)
async def generate_draft(
    job_id: int,
    payload: schemas.CoverLetterGenerateIn,
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    """Draft a tailored cover letter with the configured AI model."""
    _job_or_404(db, job_id)
    try:
        letter = await services.ai.generate_cover_letter(
            job_title=payload.job_title,
            job_description=payload.job_description,
            company_summary=payload.company_summary,
            profile=payload.profile or {},
            user_id=current["user"].id,
        )
    except Exception as exc:  # pragma: no cover - defensive
        logger.exception("AI cover letter generation failed: %s", exc)
        raise HTTPException(
            status_code=502, detail="Cover letter generation failed"
        ) from exc

    record = services.cover_letter_upsert(
        db,
        current["user"].id,
        job_id,
        schemas.CoverLetterCreate(
            job_id=job_id, resume_id=None, content=letter, version="v1"
        ),
    )
    db.commit()
    db.refresh(record)
    return record
