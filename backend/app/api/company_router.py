"""Companies router."""

from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from .. import models, schemas, services
from ..core import dependency
from ..db import session as db_session

router = APIRouter(prefix="", tags=["Companies"])


def get_db():
    yield from db_session.get_db()


@router.get("", response_model=schemas.Paginated[schemas.CompanyRead])
def list_companies(page: int = 1, page_size: int = 20, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    items, total = services.company_list(db, page, page_size)
    return {"total": total, "page": page, "page_size": page_size, "items": [schemas.CompanyRead.model_validate(c) for c in items]}


@router.post("", response_model=schemas.CompanyRead, status_code=status.HTTP_201_CREATED)
def create_company(payload: schemas.CompanyCreate, current: dict = Depends(dependency.get_current_user), db: Session = Depends(get_db)):
    c = services.company_upsert(db, payload.name, payload)
    db.commit()
    return c
