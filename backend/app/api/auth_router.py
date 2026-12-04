"""Authentication router + token login/register."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

from .. import schemas, services
from ..core import security
from ..db import session as db_session

router = APIRouter(prefix="", tags=["Authentication"])


def get_db():
    from ..db.session import get_db as _g

    yield from _g()


@router.post("/register", response_model=schemas.Token, status_code=status.HTTP_201_CREATED)
def register(payload: schemas.UserCreate, db: Session = Depends(get_db)):
    if services.user.get_by_email(db, payload.email):
        raise HTTPException(status_code=409, detail="Email already registered")
    user = services.user.create(db, payload)
    db.commit()
    token = security.create_access_token(user.id)
    return {"access_token": token, "token_type": "bearer", "user": user}


@router.post("/login", response_model=schemas.Token)
def login(form_data: Annotated[OAuth2PasswordRequestForm, Depends()], db: Session = Depends(get_db)):
    user = services.user.authenticate(db, form_data.username, form_data.password)
    if not user or not user.is_active:
        raise HTTPException(status_code=401, detail="Incorrect email or password")
    if not user.is_email_verified:
        raise HTTPException(status_code=403, detail="Email not verified")
    token = security.create_access_token(user.id)
    return {"access_token": token, "token_type": "bearer", "user": schemas.UserPublic.model_validate(user)}


@router.post("/refresh")
def refresh_token():
    """Refresh-token rotation is not enabled until revocable token storage exists."""
    raise HTTPException(
        status_code=status.HTTP_501_NOT_IMPLEMENTED,
        detail="Refresh-token rotation is not configured. Please authenticate again.",
    )
