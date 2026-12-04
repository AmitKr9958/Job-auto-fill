"""Jobs discovery + matching service (the heart of the agent)."""

from __future__ import annotations

import logging
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy import and_, desc, func
from sqlalchemy.orm import Session

from .. import models, schemas
from ..config import settings
from ..services.match import compute_match, upsert_match

logger = logging.getLogger("jobpilot.pro")


def list_all(db: Session, page: int = 1, page_size: int = 50) -> Tuple[List[models.Job], int]:
    q = db.query(models.Job).filter(models.Job.is_deleted != True).order_by(desc(models.Job.posted_date))  # noqa: E712
    total = q.count()
    return q.offset((page - 1) * page_size).limit(page_size).all(), total


def get_by_id(db: Session, job_id: int) -> Optional[models.Job]:
    return db.query(models.Job).filter(models.Job.id == job_id, models.Job.is_deleted != True).first()  # noqa: E712


def get_by_url(db: Session, url: str) -> Optional[models.Job]:
    return db.query(models.Job).filter(models.Job.url == url, models.Job.is_deleted != True).first()  # noqa: E712


def get_active(db: Session) -> List[models.Job]:
    return db.query(models.Job).filter(models.Job.is_deleted != True, models.Job.job_status == "active").all()  # noqa: E712


def _resolve_company(db: Session, company_id: Optional[int], company_name: Optional[str]) -> Optional[int]:
    if company_id is not None:
        c = db.query(models.Company).filter(models.Company.id == company_id, models.Company.is_deleted != True).first()  # noqa: E712
        if c:
            return c.id
        return None
    if company_name:
        c = db.query(models.Company).filter(models.Company.name.lower() == company_name.lower(), models.Company.is_deleted != True).first()  # noqa: E712
        if c:
            return c.id
    return None


def create(db: Session, payload: schemas.JobCreate) -> models.Job:
    company_id = _resolve_company(db, payload.company_id, payload.company_name)
    job = models.Job(
        extern_id=payload.extern_id,
        company_id=company_id,
        source=payload.source,
        title=payload.title,
        location=payload.location,
        remote_allowed=payload.remote_allowed,
        employment_type=payload.employment_type,
        salary_range=payload.salary_range,
        experience_min=payload.experience_min,
        experience_max=payload.experience_max,
        seniority=payload.seniority,
        job_description=payload.job_description,
        url=payload.url,
        career_url=payload.career_url,
        posted_date=_to_date(payload.posted_date),
        expires_date=_to_date(payload.expires_date),
        job_status=payload.job_status,
    )
    db.add(job)
    db.flush()  # ensure the autoincrement id is populated for the response model
    return job


def _to_date(s: Optional[str]):
    """Convert an ISO date string from the API into a real ``date`` object.

    SQLAlchemy's Date type rejects strings on SQLite (and drivers differ on
    PostgreSQL), which previously made discovered jobs impossible to persist.
    """
    if s is None or s == "":
        return None
    if hasattr(s, "year") and not isinstance(s, str):
        return s
    from datetime import date

    try:
        return date.fromisoformat(str(s)[:10])
    except ValueError:
        return None


def create_bulk(db: Session, payload: schemas.JobBulkCreate) -> List[models.Job]:
    created = []
    for p in payload.jobs:
        try:
            created.append(create(db, p))
        except Exception:
            db.rollback()
            continue
    return created


def search(db: Session, keywords: str, payload: schemas.JobSearch) -> List[models.Job]:
    """Text + advanced-filter search across jobs (title, description, location)."""
    q = db.query(models.Job).filter(models.Job.is_deleted != True)  # noqa: E712

    # Text keywords across title/description
    if keywords:
        k = keywords.lower()
        like = "%" + k + "%"
        q = q.filter(
            and_(
                models.Job.title.ilike(like),
                models.Job.job_description.ilike(like),
            )
        )

    # Advanced filter terms
    if payload.location:
        q = q.filter(models.Job.location.ilike("%" + payload.location.lower() + "%"))
    if payload.remote is True:
        q = q.filter(models.Job.remote_allowed == True)
    if payload.employment_type:
        q = q.filter(models.Job.employment_type.ilike("%" + payload.employment_type.lower() + "%"))
    if payload.min_experience is not None:
        q = q.filter(models.Job.experience_min >= payload.min_experience)
    if payload.max_experience is not None:
        q = q.filter(models.Job.experience_max <= payload.max_experience)
    if payload.min_salary is not None:
        q = q.filter(models.Job.salary_range.isnot(None))
    return q.order_by(desc(models.Job.posted_date)).all()


def link_to_company(job: models.Job) -> None:
    if job.company_id is None and job.company_name:
        pass  # company resolution deferred to create() in this implementation
