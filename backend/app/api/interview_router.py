"""Interviews router."""

from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from .. import schemas, services
from ..core import dependency
from ..db.session import get_db

router = APIRouter(prefix="", tags=["Interviews"])


@router.get("", response_model=List[schemas.InterviewRecordRead])
def list_interviews(current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    return services.interview_list_by_user(db, current["user"].id)


@router.post("", response_model=schemas.InterviewRecordRead, status_code=status.HTTP_201_CREATED)
def create_interview(payload: schemas.InterviewRecordCreate, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    job = services.job.get_by_id(db, payload.job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found")
    if payload.application_id is not None:
        app_row = services.application_get_by_id(db, current["user"].id, payload.application_id)
        if app_row is None:
            raise HTTPException(status_code=404, detail="Application not found")
        if app_row.job_id != payload.job_id:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Application does not belong to the specified job_id",
            )
    item = services.interview_create(db, current["user"].id, payload)
    db.commit()
    db.refresh(item)
    return item


@router.patch("/{interview_id}", response_model=schemas.InterviewRecordRead)
def update_interview(
    interview_id: int,
    payload: schemas.InterviewRecordUpdate,
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    item = services.interview_get_by_id(db, current["user"].id, interview_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Interview not found")
    services.interview_update(db, item, payload)
    db.commit()
    db.refresh(item)
    return item


@router.delete("/{interview_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_interview(
    interview_id: int,
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    item = services.interview_get_by_id(db, current["user"].id, interview_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Interview not found")
    item.soft_delete()
    db.commit()
    return None
