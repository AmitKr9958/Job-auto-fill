"""Subscription router."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from .. import schemas, services
from ..core import dependency
from ..db import session as db_session

router = APIRouter(prefix="", tags=["Subscriptions"])


from ..db.session import get_db


@router.post("", response_model=schemas.SubscriptionRead, status_code=status.HTTP_201_CREATED)
def create_subscription(payload: schemas.SubscriptionCreate, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    role = (current["user"].role or "").lower()
    if payload.plan.lower() != "free" and role not in {"admin", "superadmin"}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Self-service upgrade to paid plans is disabled without verified billing",
        )
    sub = services.subscription_upsert(db, current["user"].id, plan=payload.plan, status=payload.status)
    db.commit()
    return sub
