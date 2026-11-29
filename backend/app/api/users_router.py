"""Users router (profile, preferences, work/education/skills)."""

from __future__ import annotations

from typing import Annotated, List
from fastapi import APIRouter, Depends, HTTPException, status, Security, Request
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from .. import schemas, services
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
    return {"total": len(users), "page": 1, "page_size": 20, "items": [schemas.UserPublic.from_orm(u) for u in users]}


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
    return schemas.UserPublic.from_orm(current["user"])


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
