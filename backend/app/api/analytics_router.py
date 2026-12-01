"""Analytics router — KPI dashboard endpoints."""

from __future__ import annotations

from datetime import date, datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from ..core import dependency
from ..db import session as db_session
from ..services import analytics
from .. import schemas

router = APIRouter(prefix="/analytics", tags=["Analytics (KPI Dashboard)"])


def get_db():
    yield from db_session.get_db()


@router.get("", response_model=schemas.DashboardStatsRead)
def get_dashboard_stats(
    current: dict = Depends(dependency.get_current_user),
    from_date: Optional[date] = Query(None, description="Start date (YYYY-MM-DD)"),
    to_date: Optional[date] = Query(None, description="End date (YYYY-MM-DD)"),
    db: Session = Depends(get_db),
):
    """Get all dashboard KPIs for the authenticated user."""
    stats = analytics.get_dashboard_stats(
        db, current["user"].id, from_date, to_date
    )
    return stats


@router.get("/jobs-trend", response_model=List[schemas.TrendTrendRead])
def get_jobs_trend(
    current: dict = Depends(dependency.get_current_user),
    period: str = Query("weekly", description="weekly | monthly | daily"),
    from_date: Optional[date] = Query(None, description="Start date (YYYY-MM-DD)"),
    to_date: Optional[date] = Query(None, description="End date (YYYY-MM-DD)"),
    db: Session = Depends(get_db),
):
    """Get job discovery trend data."""
    data = analytics.get_jobs_trend(
        db, current["user"].id, period, from_date, to_date
    )
    return data


@router.get("/status-distribution", response_model=List[schemas.StatusDistributionRead])
def get_application_status_distribution(
    current: dict = Depends(dependency.get_current_user),
    from_date: Optional[date] = Query(None, description="Start date (YYYY-MM-DD)"),
    to_date: Optional[date] = Query(None, description="End date (YYYY-MM-DD)"),
    db: Session = Depends(get_db),
):
    """Get application status distribution."""
    data = analytics.get_application_status_distribution(
        db, current["user"].id, from_date, to_date
    )
    return data


@router.get("/match-score-distribution", response_model=List[schemas.MatchScoreDistributionRead])
def get_match_score_distribution(
    current: dict = Depends(dependency.get_current_user),
    bins: int = Query(5, ge=1, le=20),
    from_date: Optional[date] = Query(None, description="Start date (YYYY-MM-DD)"),
    to_date: Optional[date] = Query(None, description="End date (YYYY-MM-DD)"),
    db: Session = Depends(get_db),
):
    """Get job match score distribution."""
    data = analytics.get_match_score_distribution(
        db, current["user"].id, bins, from_date, to_date
    )
    return data


@router.get("/applications-by-company", response_model=List[schemas.CompanyDistributionRead])
def get_applications_by_company(
    current: dict = Depends(dependency.get_current_user),
    top_n: int = Query(10, ge=1, le=50),
    from_date: Optional[date] = Query(None, description="Start date (YYYY-MM-DD)"),
    to_date: Optional[date] = Query(None, description="End date (YYYY-MM-DD)"),
    db: Session = Depends(get_db),
):
    """Get applications by company."""
    data = analytics.get_applications_by_company(
        db, current["user"].id, top_n, from_date, to_date
    )
    return data


# --------------------------------------------------------------------------- #
# Direct routes (to avoid circular import issues with include_router)
# --------------------------------------------------------------------------- #
