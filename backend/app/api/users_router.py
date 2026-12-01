"""Users router (profile, preferences, work/education/skills)."""

from __future__ import annotations

from typing import Annotated, List
from fastapi import APIRouter, Depends, HTTPException, status, Security, Request
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from .. import models, schemas, services
from ..core import dependency, security
from ..db import session as db_session

router = APIRouter(
    prefix="",
    tags=["Users"],
    default_response_class=JSONResponse,
)

def get_db():
    from ..db.session import get_db as _g
    yield from _g()


def list_users(db: Session = Depends(get_db)):
    users = services.user.list_with_pagination(db, page=1, page_size=20)
    return {"total": len(users), "page": 1, "page_size": 20, "items": [schemas.UserPublic.model_validate(u) for u in users]}


def get_current_user(db: Session = Depends(get_db)):
    # Authenticated via a header-drivenJWTHook in the app; resolved by the caller.
    raise HTTPException(status_code=403, detail="Authentication not enabled in this route")


# Route for collection endpoints (e.g., GET /api/v1/users)
@router.get("/", include_in_schema=False)
def users_collection_fallback(
    request: Request = None,
    db: Session = Depends(get_db),
):
    # Check for Authorization: Bearer *** header
    auth_header = request.headers.get("Authorization", "") if request else ""
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Authentication required")
    token = auth_header.split("Bearer ")[1]
    from ..core import security
    payload = security.decode_token(token)
    if payload is None or payload.type != "access":
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    return list_users(db)


@router.get("/me", response_model=schemas.UserPublic)
def me(current: Annotated[dict, Depends(dependency.get_current_user)]):
    return schemas.UserPublic.model_validate(current["user"])


@router.get("/me/profile", response_model=schemas.UserProfileRead)
def profile_me(current: Annotated[dict, Depends(dependency.get_current_user)], db: Session = Depends(get_db)):
    p = services.user.profile_get_by_user(db, current["user"].id)
    if not p:
        raise HTTPException(status_code=404, detail="Profile not found")
    return p


@router.put("/me/profile", response_model=schemas.UserProfileRead)
def upsert_profile(payload: schemas.UserProfileCreate, current: Annotated[dict, Depends(dependency.get_current_user)], db: Session = Depends(get_db)):
    p, _ = services.user.profile_upsert(db, user_id=current["user"].id, obj_in=payload)
    db.commit()
    return p


@router.get("/me/preferences", response_model=schemas.PreferencesRead)
def preferences_me(current: Annotated[dict, Depends(dependency.get_current_user)], db: Session = Depends(get_db)):
    pref = services.user.preferences_get_by_user(db, user_id=current["user"].id)
    if not pref:
        raise HTTPException(status_code=404, detail="No preferences yet")
    return pref


# ---------------------------------------------------------------------------
# Work experience
# ---------------------------------------------------------------------------
@router.get("/me/work-experience", response_model=schemas.Paginated[schemas.WorkExperienceRead])
def list_work_experience(
    current: Annotated[dict, Depends(dependency.get_current_user)],
    db: Session = Depends(get_db),
):
    items = services.work_experience.work_get_by_user(db, current["user"].id)
    return {"total": len(items), "page": 1, "page_size": 50, "items": items}


@router.post("/me/work-experience", response_model=schemas.WorkExperienceRead, status_code=status.HTTP_201_CREATED)
def create_work_experience(
    payload: schemas.WorkExperienceCreate,
    current: Annotated[dict, Depends(dependency.get_current_user)],
    db: Session = Depends(get_db),
):
    inst = services.work_experience.work_upsert(db, user_id=current["user"].id, obj_in=payload)
    db.commit()
    db.refresh(inst)
    return inst


@router.delete("/me/work-experience/{we_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_work_experience(
    we_id: int,
    current: Annotated[dict, Depends(dependency.get_current_user)],
    db: Session = Depends(get_db),
):
    inst = db.query(models.WorkExperience).filter(
        models.WorkExperience.id == we_id,
        models.WorkExperience.user_id == current["user"].id,
        models.WorkExperience.is_deleted != True,
    ).first()
    if not inst:
        raise HTTPException(status_code=404, detail="Work experience not found")
    inst.is_deleted = True
    db.commit()
    return None


# ---------------------------------------------------------------------------
# Education
# ---------------------------------------------------------------------------
@router.get("/me/education", response_model=schemas.Paginated[schemas.EducationRead])
def list_education(
    current: Annotated[dict, Depends(dependency.get_current_user)],
    db: Session = Depends(get_db),
):
    items = services.work_experience.education_get_by_user(db, current["user"].id)
    return {"total": len(items), "page": 1, "page_size": 50, "items": items}


@router.post("/me/education", response_model=schemas.EducationRead, status_code=status.HTTP_201_CREATED)
def create_education(
    payload: schemas.EducationCreate,
    current: Annotated[dict, Depends(dependency.get_current_user)],
    db: Session = Depends(get_db),
):
    inst = services.work_experience.education_upsert(db, user_id=current["user"].id, obj_in=payload)
    db.commit()
    db.refresh(inst)
    return inst


@router.delete("/me/education/{edu_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_education(
    edu_id: int,
    current: Annotated[dict, Depends(dependency.get_current_user)],
    db: Session = Depends(get_db),
):
    inst = db.query(models.Education).filter(
        models.Education.id == edu_id,
        models.Education.user_id == current["user"].id,
        models.Education.is_deleted != True,
    ).first()
    if not inst:
        raise HTTPException(status_code=404, detail="Education entry not found")
    inst.is_deleted = True
    db.commit()
    return None


# ---------------------------------------------------------------------------
# Skills
# ---------------------------------------------------------------------------
@router.get("/me/skills", response_model=schemas.Paginated[schemas.SkillRead])
def list_skills(
    current: Annotated[dict, Depends(dependency.get_current_user)],
    db: Session = Depends(get_db),
):
    items = services.work_experience.skill_get_by_user(db, current["user"].id)
    return {"total": len(items), "page": 1, "page_size": 50, "items": items}


@router.post("/me/skills", response_model=schemas.SkillRead, status_code=status.HTTP_201_CREATED)
def create_skill(
    payload: schemas.SkillCreate,
    current: Annotated[dict, Depends(dependency.get_current_user)],
    db: Session = Depends(get_db),
):
    inst = services.work_experience.skill_upsert(db, user_id=current["user"].id, obj_in=payload)
    db.commit()
    db.refresh(inst)
    return inst


@router.delete("/me/skills/{skill_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_skill(
    skill_id: int,
    current: Annotated[dict, Depends(dependency.get_current_user)],
    db: Session = Depends(get_db),
):
    inst = db.query(models.Skill).filter(
        models.Skill.id == skill_id,
        models.Skill.user_id == current["user"].id,
        models.Skill.is_deleted != True,
    ).first()
    if not inst:
        raise HTTPException(status_code=404, detail="Skill not found")
    inst.is_deleted = True
    db.commit()
    return None


# ---------------------------------------------------------------------------
# Certifications
# ---------------------------------------------------------------------------
@router.get("/me/certifications", response_model=schemas.Paginated[schemas.CertificationRead])
def list_certifications(
    current: Annotated[dict, Depends(dependency.get_current_user)],
    db: Session = Depends(get_db),
):
    items = services.work_experience.cert_get_by_user(db, current["user"].id)
    return {"total": len(items), "page": 1, "page_size": 50, "items": items}


@router.post("/me/certifications", response_model=schemas.CertificationRead, status_code=status.HTTP_201_CREATED)
def create_certification(
    payload: schemas.CertificationCreate,
    current: Annotated[dict, Depends(dependency.get_current_user)],
    db: Session = Depends(get_db),
):
    inst = services.work_experience.cert_upsert(db, user_id=current["user"].id, obj_in=payload)
    db.commit()
    db.refresh(inst)
    return inst


@router.delete("/me/certifications/{cert_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_certification(
    cert_id: int,
    current: Annotated[dict, Depends(dependency.get_current_user)],
    db: Session = Depends(get_db),
):
    inst = db.query(models.Certification).filter(
        models.Certification.id == cert_id,
        models.Certification.user_id == current["user"].id,
        models.Certification.is_deleted != True,
    ).first()
    if not inst:
        raise HTTPException(status_code=404, detail="Certification not found")
    inst.is_deleted = True
    db.commit()
    return None
