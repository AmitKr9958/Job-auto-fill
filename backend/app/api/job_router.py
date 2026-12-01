"""Jobs discovery + matching router."""

from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from .. import models, schemas, services
from ..core import dependency
from ..db import session as db_session

router = APIRouter(prefix="", tags=["Jobs"])


def get_db():
    yield from db_session.get_db()


@router.post("", response_model=schemas.JobRead, status_code=status.HTTP_201_CREATED)
def create_job(payload: schemas.JobCreate, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    job = services.job.create(db, payload)
    db.commit()
    return job


@router.post("/bulk", response_model=List[schemas.JobRead])
def bulk_create(payload: schemas.JobBulkCreate, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    jobs = services.job.create_bulk(db, payload)
    db.commit()
    return jobs


@router.get("", response_model=schemas.JobList)
def list_jobs(page: int = 1, page_size: int = 50, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    items, total = services.job.list_all(db, page, page_size)
    return {"total": total, "page": page, "page_size": page_size, "items": [schemas.JobRead.model_validate(j) for j in items]}


@router.get("/{job_id}", response_model=schemas.JobRead)
def get_job(job_id: int, db: Session = Depends(get_db)):
    job = services.job.get_by_id(db, job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return job


@router.get("/{job_id}/match", response_model=schemas.JobMatchRead)
def match_job(job_id: int, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    job = services.job.get_by_id(db, job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    # Build candidate from user profile + preferences + skills + work experience
    user = current["user"]
    candidate = _build_candidate(db, user.id)
    services.match.upsert_match(db, job, candidate)
    match = db.query(models.JobMatchScore).filter(models.JobMatchScore.job_id == job.id, models.JobMatchScore.user_id == user.id).first()
    if not match:
        raise HTTPException(status_code=500, detail="match not persisted")
    return schemas.JobMatchRead.model_validate(match)


@router.post("/{job_id}/match/recompute", response_model=schemas.JobMatchRead)
def recompute_match(job_id: int, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    job = services.job.get_by_id(db, job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    user = current["user"]
    candidate = _build_candidate(db, user.id)
    services.match.upsert_match(db, job, candidate)
    match = db.query(models.JobMatchScore).filter(models.JobMatchScore.job_id == job.id, models.JobMatchScore.user_id == user.id).first()
    if not match:
        raise HTTPException(status_code=500, detail="match not persisted")
    return match


@router.post("/search", response_model=List[schemas.JobRead])
def search_jobs(payload: schemas.JobSearch, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    """Search jobs by title/description keywords with advanced filters."""
    jobs = services.job.search(db, payload.keywords, payload)
    return [schemas.JobRead.model_validate(j) for j in jobs]


def _build_candidate(db: Session, user_id: int) -> dict:
    c: dict = {"user_id": user_id}
    p = services.user.profile_get_by_user(db, user_id)
    if p:
        c["profile"] = {k: getattr(p, k) for k in ("headline", "total_experience_years", "relevant_experience_years", "location") if hasattr(p, k)}
    exps = services.work_experience.work_get_by_user(db, user_id)
    c["work_experience"] = [ {"designation": e.designation, "company": e.company, "location": e.location} for e in exps ]
    skills = services.skill_get_by_user(db, user_id)
    c["skills"] = [ {"name": s.name, "category": s.category, "proficiency": s.proficiency} for s in skills ]
    cnt = services.user.preferences_get_by_user(db, user_id)
    if cnt:
        c["preferred_locations"] = cnt.preferred_locations
    return c
