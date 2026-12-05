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
    return (
        db.query(models.WorkExperience)
        .filter(
            models.WorkExperience.user_id == user_id,
            models.WorkExperience.is_deleted != True,  # noqa: E712
        )
        .order_by(models.WorkExperience.start_date.desc())
        .all()
    )


def work_upsert(db: Session, user_id: int, obj_in: schemas.WorkExperienceCreate) -> models.WorkExperience:
    data = _non_none(obj_in.model_dump())
    inst = (
        db.query(models.WorkExperience)
        .filter(
            models.WorkExperience.user_id == user_id,
            models.WorkExperience.company == obj_in.company,
            models.WorkExperience.designation == obj_in.designation,
            models.WorkExperience.start_date == obj_in.start_date,
            models.WorkExperience.end_date == obj_in.end_date,
        )
        .first()
    )
    if inst is None:
        inst = models.WorkExperience(user_id=user_id)
        db.add(inst)
    else:
        inst.is_deleted = False
        inst.deleted_at = None
    for field, value in data.items():
        setattr(inst, field, value)
    db.flush()
    return inst


# --------------------------------------------------------------------------- #
# Education
# --------------------------------------------------------------------------- #
def education_get_by_user(db: Session, user_id: int) -> List[models.Education]:
    return (
        db.query(models.Education)
        .filter(
            models.Education.user_id == user_id,
            models.Education.is_deleted != True,  # noqa: E712
        )
        .order_by(models.Education.end_date.desc())
        .all()
    )


def education_upsert(db: Session, user_id: int, obj_in: schemas.EducationCreate) -> models.Education:
    data = _non_none(obj_in.model_dump())
    inst = (
        db.query(models.Education)
        .filter(
            models.Education.user_id == user_id,
            models.Education.school == obj_in.school,
            models.Education.degree == obj_in.degree,
            models.Education.field_of_study == obj_in.field_of_study,
            models.Education.start_date == obj_in.start_date,
            models.Education.end_date == obj_in.end_date,
        )
        .first()
    )
    if inst is None:
        inst = models.Education(user_id=user_id)
        db.add(inst)
    else:
        inst.is_deleted = False
        inst.deleted_at = None
    for field, value in data.items():
        setattr(inst, field, value)
    db.flush()
    return inst


# --------------------------------------------------------------------------- #
# Skills
# --------------------------------------------------------------------------- #
def skill_get_by_user(db: Session, user_id: int) -> List[models.Skill]:
    return (
        db.query(models.Skill)
        .filter(
            models.Skill.user_id == user_id,
            models.Skill.is_deleted != True,  # noqa: E712
        )
        .order_by(models.Skill.name)
        .all()
    )


def skill_upsert(db: Session, user_id: int, obj_in: schemas.SkillCreate) -> models.Skill:
    data = _non_none(obj_in.model_dump())
    inst = (
        db.query(models.Skill)
        .filter(
            models.Skill.user_id == user_id,
            models.Skill.name == obj_in.name,
        )
        .first()
    )
    if inst is None:
        inst = models.Skill(user_id=user_id)
        db.add(inst)
    else:
        inst.is_deleted = False
        inst.deleted_at = None
    for field, value in data.items():
        setattr(inst, field, value)
    db.flush()
    return inst


# --------------------------------------------------------------------------- #
# Certifications
# --------------------------------------------------------------------------- #
def cert_get_by_user(db: Session, user_id: int) -> List[models.Certification]:
    return (
        db.query(models.Certification)
        .filter(
            models.Certification.user_id == user_id,
            models.Certification.is_deleted != True,  # noqa: E712
        )
        .order_by(models.Certification.name)
        .all()
    )


def cert_upsert(db: Session, user_id: int, obj_in: schemas.CertificationCreate) -> models.Certification:
    data = _non_none(obj_in.model_dump())
    inst = (
        db.query(models.Certification)
        .filter(
            models.Certification.user_id == user_id,
            models.Certification.name == obj_in.name,
            models.Certification.issuer == obj_in.issuer,
        )
        .first()
    )
    if inst is None:
        inst = models.Certification(user_id=user_id)
        db.add(inst)
    else:
        inst.is_deleted = False
        inst.deleted_at = None
    for field, value in data.items():
        setattr(inst, field, value)
    db.flush()
    return inst
