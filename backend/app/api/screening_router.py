"""Screening questions router."""

from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
import logging

from .. import models, schemas, services
from ..core import dependency
from ..db import session as db_session

logger = logging.getLogger(__name__)
router = APIRouter(prefix="", tags=["Screening"])


from ..db.session import get_db


@router.get("/{job_id}", response_model=List[schemas.ScreeningQuestionRead])
def list_screening_questions(job_id: int, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    return services.screening_q_get_by_job(db, job_id)


@router.post("/{job_id}/draft-answers", response_model=list)
async def draft_screening_answers(job_id: int, payload: schemas.ScreeningAnswersGenerateIn, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    """Draft AI answers to screening questions."""
    job = services.job_get_by_id(db, job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    try:
        answers = await services.ai.generate_screening_answers(
            job_title=job.title,
            job_description=job.job_description or "",
            profile=payload.profile or {},
            questions=payload.questions,
            user_id=current["user"].id,
        )
    except Exception as exc:  # pragma: no cover - defensive
        logger.exception("AI screening answers failed: %s", exc)
        raise HTTPException(status_code=502, detail="Screening answers generation failed") from exc
    return answers


@router.post("/{job_id}/answers", response_model=schemas.ScreeningAnswerRead)
def add_answer(job_id: int, payload: schemas.ScreeningAnswerCreate, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    from .. import services as svc

    application = svc.application_get_by_id(
        db, current["user"].id, payload.application_id
    )
    if application is None or application.job_id != job_id:
        raise HTTPException(status_code=404, detail="Application not found for this job")
    question = db.query(models.ScreeningQuestion).filter(
        models.ScreeningQuestion.id == payload.question_id,
        models.ScreeningQuestion.job_id == job_id,
    ).first()
    if question is None:
        raise HTTPException(status_code=404, detail="Screening question not found")
    answer = svc.screening_a_add(
        db,
        payload.application_id,
        payload.question_id,
        (payload.answer_text or "")[:4000],
    )
    db.commit()
    db.refresh(answer)
    return answer
