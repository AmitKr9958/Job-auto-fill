"""Authentication router: registration, login and explicit refresh refusal."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import schemas, services
from ..core import rate_limit, security
from ..db.session import get_db

router = APIRouter(prefix="", tags=["Authentication"])


def _client_ip(request: Request) -> str:
    # Render terminates TLS in front of the app; use the last proxy hop rather
    # than trusting a client-supplied value blindly.
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        return forwarded.split(",")[-1].strip()[:64]
    return (request.client.host if request.client else "unknown")[:64]


@router.post("/register", response_model=schemas.Token, status_code=status.HTTP_201_CREATED)
def register(payload: schemas.UserCreate, db: Session = Depends(get_db)):
    if services.user.get_by_email(db, payload.email):
        raise HTTPException(status_code=409, detail="Email already registered")
    try:
        user = services.user.create(db, payload)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Email already registered") from None
    db.refresh(user)
    token = security.create_access_token(user.id)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": schemas.UserPublic.model_validate(user),
    }


@router.post("/login", response_model=schemas.Token)
def login(
    request: Request,
    form_data: Annotated[OAuth2PasswordRequestForm, Depends()],
    db: Session = Depends(get_db),
):
    email = form_data.username.strip().lower()
    ip = _client_ip(request)
    if rate_limit.is_limited(email, ip):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many sign-in attempts. Try again in a few minutes.",
            headers={"Retry-After": "300"},
        )

    user = services.user.authenticate(db, email, form_data.password)
    if not user or not user.is_active:
        rate_limit.record_failure(email, ip)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_email_verified:
        raise HTTPException(status_code=403, detail="Email not verified")

    rate_limit.clear_failures(email, ip)
    user.login_at = datetime.now(timezone.utc)
    user.login_count = (user.login_count or 0) + 1
    db.commit()
    db.refresh(user)
    token = security.create_access_token(user.id)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": schemas.UserPublic.model_validate(user),
    }


@router.post("/refresh")
def refresh_token():
    """Refresh-token rotation is not enabled until revocable token storage exists."""
    raise HTTPException(
        status_code=status.HTTP_501_NOT_IMPLEMENTED,
        detail="Refresh-token rotation is not configured. Please authenticate again.",
    )
