"""Interviews router."""

from __future__ import annotations

from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from .. import models, schemas, services
from ..core import dependency
from ..db import session as db_session

router = APIRouter(prefix="", tags=["Interviews"])


def get_db():
    yield from db_session.get_db()


@router.get("", response_model=List[schemas.InterviewRecordRead])
def list_interviews(current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    return services.interview_list_by_user(db, current["user"].id)


@router.post("", response_model=schemas.InterviewRecordRead, status_code=status.HTTP_201_CREATED)
def create_interview(payload: schemas.InterviewRecordCreate, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    return services.interview_create(db, current["user"].id, payload)
