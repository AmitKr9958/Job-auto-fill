"""Users router (profile, preferences, work/education/skills)."""

from __future__ import annotations

from typing import Annotated, List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from .. import schemas, services
from ..core import security
from ..db import session as db_session

router = APIRouter(prefix="/{user_id}", tags=["Users"])


def get_db():
    from ..db.session import get_db as _g
    yield from _g()


def get_current_user(db: Session = Depends(get_db)):
    # Authenticated via a header-drivenJWTHook in the app; resolved by the caller.
    raise HTTPException(status_code=403, detail="Authentication not enabled in this route")


@router.get("", response_model=schemas.Paginated[schemas.UserPublic])
def list_users(db: Session = Depends(get_db)):
    users = services.user.list_with_pagination(db, page=1, page_size=20)
    return {"total": len(users), "page": 1, "page_size": 20, "items": [schemas.UserPublic.from_orm(u) for u in users]}


@router.get("/me", response_model=schemas.UserPublic)
def me(current: Annotated[dict, Depends(get_current_user)]):
    return schemas.UserPublic.from_orm(current["user"])


@router.get("/me/profile", response_model=schemas.UserProfileRead)
def profile_me(current: Annotated[dict, Depends(get_current_user)], db: Session = Depends(get_db)):
    p = services.profile.get_by_user(db, current["user"].id)
    if not p:
        raise HTTPException(status_code=404, detail="Profile not found")
    return p


@router.put("/me/profile", response_model=schemas.UserProfileRead)
def upsert_profile(payload: schemas.UserProfileCreate, current: Annotated[dict, Depends(get_current_user)], db: Session = Depends(get_db)):
    p, _ = services.profile.upsert(db, user_id=current["user"].id, obj_in=payload)
    db.commit()
    return p


@router.get("/me/preferences", response_model=schemas.PreferencesRead)
def preferences_me(current: Annotated[dict, Depends(get_current_user)], db: Session = Depends(get_db)):
    pref = services.preferences.get_by_user(db, user_id=current["user"].id)
    if not pref:
        raise HTTPException(status_code=404, detail="No preferences yet")
    return pref
