"""Applications router."""

from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from .. import models, schemas, services
from ..core import dependency
from ..db import session as db_session

router = APIRouter(prefix="", tags=["Applications"])


def get_db():
    yield from db_session.get_db()


@router.get("", response_model=schemas.Paginated[schemas.ApplicationRead])
def list_applications(page: int = 1, page_size: int = 50, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    items, total = services.application_list_by_user(db, current["user"].id, page, page_size)
    return {"total": total, "page": page, "page_size": page_size, "items": [schemas.ApplicationRead.model_validate(a) for a in items]}


@router.get("/me", response_model=schemas.Paginated[schemas.ApplicationRead])
def list_my_applications(current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    return list_applications(current=current, db=db, page=1, page_size=50)  # type: ignore[arg-type]


@router.get("/{app_id}", response_model=schemas.ApplicationRead)
def get_application(app_id: int, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    app = services.application_get_by_job(db, current["user"].id, app_id)
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")
    return app


@router.post("", response_model=schemas.ApplicationRead, status_code=status.HTTP_201_CREATED)
def create_application(payload: schemas.ApplicationCreate, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    app = services.application_create(db, current["user"].id, payload)
    db.commit()
    return app


@router.put("/{app_id}", response_model=schemas.ApplicationRead)
def update_application(app_id: int, payload: schemas.ApplicationUpdate, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    app = services.application_get_by_job(db, current["user"].id, app_id)
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")
    return services.application_update(db, app, payload)


@router.put("/{app_id}/submit", response_model=schemas.ApplicationRead)
def submit_application(app_id: int, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    """Mark an application as submitted (auto-apply path). Human review gate here."""
    app = services.application_get_by_job(db, current["user"].id, app_id)
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")
    payload = {"status": "Applied", "submission_date": __import__("datetime").date.today().isoformat()}
    return services.application_mark_submitted(db, current["user"].id, app_id, payload)


@router.post("/{app_id}/event", response_model=schemas.ApplicationEventRead)
def create_event(app_id: int, payload: schemas.ApplicationEventCreate, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    from .. import services as svc

    app = services.application_get_by_job(db, current["user"].id, app_id)
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")
    ev = svc.application_create_event(db, app_id, payload.event_type, payload.payload)
    db.commit()
    return ev
