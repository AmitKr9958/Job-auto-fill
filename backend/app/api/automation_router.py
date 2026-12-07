"""Automation tasks and user-scheduled background job routes."""

from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from .. import models, schemas
from ..core import dependency
from ..db.session import get_db
from ..services import scheduler as scheduler_svc
from ..services.system_services import (
    automation_log_add,
    automation_task_create,
    scheduled_job_list,
)

router = APIRouter(prefix="", tags=["Automation"])


@router.get("", response_model=List[schemas.AutomationTaskRead])
def list_tasks(current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    return (
        db.query(models.AutomationTask)
        .filter(
            models.AutomationTask.user_id == current["user"].id,
            models.AutomationTask.is_deleted != True,  # noqa: E712
        )
        .all()
    )


@router.post("", response_model=schemas.AutomationTaskRead, status_code=status.HTTP_201_CREATED)
def create_task(payload: schemas.AutomationTaskCreate, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    t = automation_task_create(db, current["user"].id, payload.task_type, payload.payload_json)
    db.commit()
    return t


@router.post("/{t_id}/log", response_model=schemas.AutomationLogRead)
def add_log(t_id: int, level: str = "info", message: str = "", current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    task = db.query(models.AutomationTask).filter(
        models.AutomationTask.id == t_id,
        models.AutomationTask.user_id == current["user"].id,
    ).first()
    if task is None:
        raise HTTPException(status_code=404, detail="Automation task not found")
    log = automation_log_add(db, t_id, level, message[:2000])
    db.commit()
    db.refresh(log)
    return log


# --------------------------------------------------------------------------- #
# Scheduled jobs (APScheduler-backed)
# --------------------------------------------------------------------------- #
@router.get("/scheduled-jobs", response_model=List[schemas.ScheduledJobRead])
def list_scheduled_jobs(
    active_only: bool = True,
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    return scheduled_job_list(db, current["user"].id, active_only=active_only)


@router.post("/scheduled-jobs", response_model=schemas.ScheduledJobRead, status_code=status.HTTP_201_CREATED)
def create_scheduled_job(payload: schemas.ScheduledJobCreate, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    user = current["user"]
    if payload.job_type == scheduler_svc.JOB_TYPE_CLEANUP and user.role not in {"admin", "superadmin"}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Global cleanup schedules require admin privileges.",
        )
    existing_count = (
        db.query(models.ScheduledJob)
        .filter(
            models.ScheduledJob.user_id == user.id,
            models.ScheduledJob.is_deleted != True,  # noqa: E712
        )
        .count()
    )
    if existing_count >= 20:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Maximum of 20 scheduled jobs per user reached.",
        )
    try:
        return scheduler_svc.create_scheduled_job(
            db,
            user.id,
            payload.job_type,
            payload.cron_expression,
            payload.timezone,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from None


@router.post("/scheduled-jobs/{job_id}/toggle", response_model=schemas.ScheduledJobRead)
def toggle_scheduled_job(job_id: int, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    job = scheduler_svc.toggle_scheduled_job(db, job_id, current["user"].id)
    if job is None:
        raise HTTPException(status_code=404, detail="Scheduled job not found")
    return job


@router.get("/scheduled-jobs/{job_id}/runs", response_model=List[schemas.ScheduledJobRunRead])
def list_scheduled_job_runs(job_id: int, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    job = db.query(models.ScheduledJob).filter(
        models.ScheduledJob.id == job_id,
        models.ScheduledJob.user_id == current["user"].id,
        models.ScheduledJob.is_deleted != True,  # noqa: E712
    ).first()
    if job is None:
        raise HTTPException(status_code=404, detail="Scheduled job not found")
    return scheduler_svc.list_job_runs(db, job_id=job_id, user_id=current["user"].id)


@router.delete("/scheduled-jobs/{job_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_scheduled_job(job_id: int, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    if not scheduler_svc.delete_scheduled_job(db, job_id, current["user"].id):
        raise HTTPException(status_code=404, detail="Scheduled job not found")
    return None
