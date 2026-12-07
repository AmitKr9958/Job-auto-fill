"""Applications router (user-scoped CRUD + human-confirmed submission)."""

from __future__ import annotations

from datetime import date
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from .. import models, schemas, services
from ..core import dependency
from ..db.session import get_db

router = APIRouter(prefix="", tags=["Applications"])


@router.get("", response_model=schemas.Paginated[schemas.ApplicationRead])
def list_applications(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    items, total = services.application_list_by_user(
        db, current["user"].id, page, page_size
    )
    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": [schemas.ApplicationRead.model_validate(a) for a in items],
    }


@router.get("/me", response_model=schemas.Paginated[schemas.ApplicationRead])
def list_my_applications(
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    return list_applications(current=current, db=db, page=1, page_size=50)


@router.get("/reminders/upcoming", response_model=List[schemas.ApplicationRead])
def upcoming_reminders(
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    return (
        db.query(models.Application)
        .options(joinedload(models.Application.job).joinedload(models.Job.company))
        .filter(
            models.Application.user_id == current["user"].id,
            models.Application.is_deleted != True,  # noqa: E712
            models.Application.reminder_at.isnot(None),
        )
        .order_by(models.Application.reminder_at.asc())
        .limit(100)
        .all()
    )


@router.get("/{app_id}", response_model=schemas.ApplicationRead)
def get_application(
    app_id: int,
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    application = services.application_get_by_id(db, current["user"].id, app_id)
    if not application:
        raise HTTPException(status_code=404, detail="Application not found")
    return application


@router.post("", response_model=schemas.ApplicationRead, status_code=status.HTTP_201_CREATED)
def create_application(
    payload: schemas.ApplicationCreate,
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    job = services.job.get_by_id(db, payload.job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found")
    existing = services.application_get_by_job(
        db, current["user"].id, payload.job_id
    )
    if existing is not None:
        raise HTTPException(
            status_code=409,
            detail="An application record already exists for this job",
        )
    if payload.status == "Applied" and not payload.reviewed:
        raise HTTPException(
            status_code=409,
            detail="Review the application and confirm via /submit?confirm=true before marking Applied",
        )
    application = services.application_create(db, current["user"].id, payload)
    db.flush()
    services.application_create_event(
        db,
        application.id,
        "created",
        {"status": application.status, "reviewed": application.reviewed},
    )
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="An application record already exists for this job",
        ) from None
    db.refresh(application)
    return application


@router.put("/{app_id}", response_model=schemas.ApplicationRead)
def update_application(
    app_id: int,
    payload: schemas.ApplicationUpdate,
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    application = services.application_get_by_id(db, current["user"].id, app_id)
    if not application:
        raise HTTPException(status_code=404, detail="Application not found")
    previous_status = application.status
    previous_reviewed = bool(application.reviewed)
    effective_reviewed = (
        bool(payload.reviewed) if payload.reviewed is not None else previous_reviewed
    )
    if payload.status == "Applied" and not effective_reviewed:
        raise HTTPException(
            status_code=409,
            detail="Mark the application as reviewed and confirm via /submit?confirm=true before setting Applied",
        )
    updated = services.application_update(db, application, payload)
    changes: dict[str, object] = {}
    if payload.status is not None and payload.status != previous_status:
        changes["from_status"] = previous_status
        changes["to_status"] = payload.status
    if payload.reviewed is not None and bool(payload.reviewed) != previous_reviewed:
        changes["reviewed"] = bool(payload.reviewed)
    if changes:
        services.application_create_event(db, application.id, "updated", changes)
    db.commit()
    db.refresh(updated)
    return updated


@router.put("/{app_id}/submit", response_model=schemas.ApplicationRead)
def submit_application(
    app_id: int,
    confirm: bool = Query(
        False,
        description="Must be true after the human has reviewed the application.",
    ),
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    """Record a real submission only after explicit human confirmation.

    JobPilot never submits an application by itself.  The browser extension
    fills the form, the user reviews it, and only then may this endpoint be
    called with ``confirm=true``.
    """
    application = services.application_get_by_id(db, current["user"].id, app_id)
    if not application:
        raise HTTPException(status_code=404, detail="Application not found")
    if not confirm:
        raise HTTPException(
            status_code=409,
            detail="Human confirmation is required before recording a submission",
        )
    if not application.reviewed:
        raise HTTPException(
            status_code=409,
            detail="Mark the application as reviewed before submitting",
        )
    previous_status = application.status
    application.status = "Applied"
    application.submission_date = date.today()
    services.application_create_event(
        db,
        application.id,
        "submitted",
        {
            "from_status": previous_status,
            "to_status": "Applied",
            "human_confirmed": True,
            "submission_date": application.submission_date.isoformat(),
        },
    )
    db.commit()
    db.refresh(application)
    return application


@router.get("/{app_id}/events", response_model=list[schemas.ApplicationEventRead])
def list_events(
    app_id: int,
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    application = services.application_get_by_id(db, current["user"].id, app_id)
    if not application:
        raise HTTPException(status_code=404, detail="Application not found")
    events = (
        db.query(models.ApplicationEvent)
        .filter(models.ApplicationEvent.application_id == app_id)
        .order_by(models.ApplicationEvent.id.desc())
        .limit(200)
        .all()
    )
    return [schemas.ApplicationEventRead.model_validate(event) for event in events]


@router.post("/{app_id}/event", response_model=schemas.ApplicationEventRead)
def create_event(
    app_id: int,
    payload: schemas.ApplicationEventCreate,
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    application = services.application_get_by_id(db, current["user"].id, app_id)
    if not application:
        raise HTTPException(status_code=404, detail="Application not found")
    if (payload.event_type or "").strip().lower() == "submitted":
        raise HTTPException(
            status_code=403,
            detail="Submission audit events can only be created via PUT /applications/{id}/submit?confirm=true",
        )
    event = services.application_create_event(
        db, app_id, payload.event_type, payload.payload
    )
    db.commit()
    db.refresh(event)
    return event
