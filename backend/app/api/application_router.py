"""Applications router (user-scoped CRUD + human-confirmed submission)."""

from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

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
    application = services.application_create(db, current["user"].id, payload)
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
    updated = services.application_update(db, application, payload)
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
    application.status = "Applied"
    application.submission_date = date.today()
    db.commit()
    db.refresh(application)
    return application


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
    event = services.application_create_event(
        db, app_id, payload.event_type, payload.payload
    )
    db.commit()
    db.refresh(event)
    return event
