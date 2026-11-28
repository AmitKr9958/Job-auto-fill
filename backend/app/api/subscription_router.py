"""Subscription router."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from .. import schemas, services
from ..core import dependency
from ..db import session as db_session

router = APIRouter(prefix="", tags=["Subscriptions"])


def get_db():
    yield from db_session.get_db()


@router.post("", response_model=schemas.SubscriptionRead, status_code=status.HTTP_201_CREATED)
def create_subscription(payload: schemas.SubscriptionCreate, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    sub = services.subscription_upsert(db, current["user"].id, plan=payload.plan, status=payload.status)
    db.commit()
    return sub
