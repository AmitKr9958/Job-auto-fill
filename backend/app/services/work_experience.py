"""Profile, education, experience, skills, certification services."""

from __future__ import annotations

from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from .. import models, schemas


def _non_none(d: Dict[str, Any]) -> Dict[str, Any]:
    return {k: v for k, v in d.items() if v is not None}


# --------------------------------------------------------------------------- #
# Work experience
# --------------------------------------------------------------------------- #
def work_get_by_user(db: Session, user_id: int) -> List[models.WorkExperience]:
    return db.query(models.WorkExperience).filter(models.WorkExperience.user_id == user_id).order_by(models.WorkExperience.start_date.desc()).all()


def work_upsert(db: Session, user_id: int, obj_in: schemas.WorkExperienceCreate) -> models.WorkExperience:
    inst = models.WorkExperience(user_id=user_id)
    for field, value in _non_none(obj_in.model_dump()).items():
        setattr(inst, field, value)
    db.add(inst)
    db.flush()
    return inst


# --------------------------------------------------------------------------- #
# Education
# --------------------------------------------------------------------------- #
def education_get_by_user(db: Session, user_id: int) -> List[models.Education]:
    return db.query(models.Education).filter(models.Education.user_id == user_id).order_by(models.Education.end_date.desc()).all()


def education_upsert(db: Session, user_id: int, obj_in: schemas.EducationCreate) -> models.Education:
    inst = models.Education(user_id=user_id)
    for field, value in _non_none(obj_in.model_dump()).items():
        setattr(inst, field, value)
    db.add(inst)
    db.flush()
    return inst


# --------------------------------------------------------------------------- #
# Skills
# --------------------------------------------------------------------------- #
def skill_get_by_user(db: Session, user_id: int) -> List[models.Skill]:
    return db.query(models.Skill).filter(models.Skill.user_id == user_id).order_by(models.Skill.name).all()


def skill_upsert(db: Session, user_id: int, obj_in: schemas.SkillCreate) -> models.Skill:
    inst = models.Skill(user_id=user_id)
    for field, value in _non_none(obj_in.model_dump()).items():
        setattr(inst, field, value)
    db.add(inst)
    db.flush()
    return inst


# --------------------------------------------------------------------------- #
# Certifications
# --------------------------------------------------------------------------- #
def cert_get_by_user(db: Session, user_id: int) -> List[models.Certification]:
    return db.query(models.Certification).filter(models.Certification.user_id == user_id).order_by(models.Certification.name).all()


def cert_upsert(db: Session, user_id: int, obj_in: schemas.CertificationCreate) -> models.Certification:
    inst = models.Certification(user_id=user_id)
    for field, value in _non_none(obj_in.model_dump()).items():
        setattr(inst, field, value)
    db.add(inst)
    db.flush()
    return inst
