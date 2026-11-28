"""Resume + cover-letter + company services."""

from __future__ import annotations

from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from .. import models, schemas
from ..config import settings


def resume_list_by_user(db: Session, user_id: int, is_master: Optional[bool] = None) -> List[models.Resume]:
    q = db.query(models.Resume).filter(models.Resume.user_id == user_id, models.Resume.is_deleted != True)  # noqa: E712
    if is_master is not None:
        q = q.filter(models.Resume.is_master == is_master)
    return q.order_by(models.Resume.is_master.desc(), models.Resume.created_at.desc()).all()


def resume_create(db: Session, user_id: int, obj_in: schemas.ResumeCreate) -> models.Resume:
    r = models.Resume(user_id=user_id, **obj_in.model_dump())
    db.add(r)
    return r


def resume_generate_version(db: Session, user_id: int, **kwargs) -> models.ResumeVersion:
    obj = models.ResumeVersion(resume_id=kwargs.pop("resume_id"), **kwargs)
    db.add(obj)
    return obj


def cover_letter_get_by_user_and_job(db: Session, user_id: int, job_id: int) -> Optional[models.CoverLetter]:
    return (
        db.query(models.CoverLetter)
        .filter(models.CoverLetter.user_id == user_id, models.CoverLetter.job_id == job_id)
        .first()
    )


def cover_letter_upsert(db: Session, user_id: int, job_id: int, obj_in: schemas.CoverLetterCreate) -> models.CoverLetter:
    cl = cover_letter_get_by_user_and_job(db, user_id, job_id)
    if cl is None:
        cl = models.CoverLetter(user_id=user_id, job_id=job_id)
        db.add(cl)
    for field, value in obj_in.model_dump(exclude_none=True).items():
        setattr(cl, field, value)
    return cl


def company_list(db: Session, page: int = 1, page_size: int = 50) -> Tuple[List[models.Company], int]:
    q = db.query(models.Company).filter(models.Company.is_deleted != True)  # noqa: E712
    total = q.count()
    return q.offset((page - 1) * page_size).limit(page_size).all(), total


def company_get_by_name(db: Session, name: str) -> Optional[models.Company]:
    return db.query(models.Company).filter(models.Company.name == name, models.Company.is_deleted != True).first()  # noqa: E712


def company_upsert(db: Session, name: str, obj_in: schemas.CompanyUpdate) -> models.Company:
    c = company_get_by_name(db, name)
    if c is None:
        c = models.Company(name=name)
        db.add(c)
    for field, value in obj_in.model_dump(exclude_none=True).items():
        setattr(c, field, value)
    return c
