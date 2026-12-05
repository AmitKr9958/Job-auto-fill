"""Integrations router.

Credential values are write-only and encrypted at rest with AES-256-GCM.
No route serializes an access token, refresh token or credentials blob back
to the browser.
"""

from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from .. import schemas, services
from ..core import dependency
from ..db.session import get_db

router = APIRouter(prefix="", tags=["Integrations"])


@router.get("", response_model=List[schemas.UserIntegrationPublic])
def list_integrations(
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    return services.integration_list_by_user(db, current["user"].id)


@router.get(
    "/{platform}",
    response_model=schemas.UserIntegrationPublic,
)
def get_integration(
    platform: str,
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    integration = services.integration_get_by_user_and_platform(
        db, current["user"].id, platform
    )
    if not integration:
        raise HTTPException(status_code=404, detail="Integration not found")
    return integration


@router.put(
    "/{platform}",
    response_model=schemas.UserIntegrationPublic,
)
def upsert_integration(
    platform: str,
    payload: schemas.UserIntegrationCreate,
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    integration = services.integration_upsert(
        db,
        current["user"].id,
        platform,
        access_token=payload.access_token,
        refresh_token=payload.refresh_token,
        expires_at=payload.expires_at,
        is_active=payload.is_active,
    )
    db.commit()
    db.refresh(integration)
    return integration


@router.delete("/{platform}", status_code=status.HTTP_204_NO_CONTENT)
def revoke_integration(
    platform: str,
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
):
    revoked = services.integration_revoke(db, current["user"].id, platform)
    if not revoked:
        raise HTTPException(status_code=404, detail="Integration not found")
    db.commit()
    return None
