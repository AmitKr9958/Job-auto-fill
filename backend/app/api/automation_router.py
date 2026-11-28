"""Automation tasks router."""

from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from .. import models, schemas, services
from ..core import dependency
from ..db import session as db_session

router = APIRouter(prefix="", tags=["Automation"])


def get_db():
    yield from db_session.get_db()


@router.get("", response_model=List[schemas.AutomationTaskRead])
def list_tasks(current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    return db.query(models.AutomationTask).filter(models.AutomationTask.user_id == current["user"].id).all()


@router.post("", response_model=schemas.AutomationTaskRead, status_code=status.HTTP_201_CREATED)
def create_task(payload: schemas.AutomationTaskCreate, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    t = services.automation_task_create(db, current["user"].id, payload.task_type, payload.payload_json)
    db.commit()
    return t


@router.post("/{t_id}/log", response_model=schemas.AutomationLogRead)
def add_log(t_id: int, level: str = "info", message: str = "", current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    log = services.automation_log_add(db, t_id, level, message)
    db.commit()
    return log
