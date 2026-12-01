"""Application factory + entrypoint for AI JobPilot Pro backend."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from typing import List, Optional

from fastapi import (
    Depends,
    FastAPI,
    Query,
)
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware

from datetime import date

from . import config
from .config import settings
from .core import security, dependency
from .db.session import engine, get_db, SessionLocal
from .db.base import Base
from .api import (
    auth_router, ai_proxy_router, health_router, users_router, jobs_router,
    application_router, resume_router, cover_letter_router,
    company_router, screening_router, interview_router,
    automation_router, notification_router, subscription_router,
    integration_router, audit_router, ai_usage_router,
    search_history_router,
)
from . import schemas

# --------------------------------------------------------------------------- #
# Logging
# --------------------------------------------------------------------------- #
logging.basicConfig(
    level=logging.INFO if settings.ENVIRONMENT == "development" else logging.WARNING,
    format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
)
logger = logging.getLogger("jobpilot.pro")


from sqlalchemy import text
from sqlalchemy import inspect as sqlalchemy_inspect

# --------------------------------------------------------------------------- #
# Lifespan
# --------------------------------------------------------------------------- #
@asynccontextmanager
async def lifespan(app: FastAPI):
    # DEV-only: create all tables so `uvicorn app.main:app` works out of the box.
    # In production, provision Postgres + run `alembic upgrade head`.
    if settings.CREATE_ALL_ON_START:
        try:
            with SessionLocal() as session:
                inspector = sqlalchemy_inspect(engine)
                tables = inspector.get_table_names()
                if not tables:
                    Base.metadata.create_all(bind=engine)
                    logger.info("Created all tables from Base.metadata (dev bootstrap).")
        except Exception:
            Base.metadata.create_all(bind=engine)
            logger.info("Created tables from Base.metadata (dev fallback).")
    yield


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description=(
        "AI JobPilot Pro — job search, resume optimisation, and application automation.\n"
        "Docs: /docs | OpenAPI: /openapi.json"
    ),
    lifespan=lifespan,
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Routers
app.include_router(health_router, tags=["System"])
app.include_router(auth_router, prefix="/api/v1/auth", tags=["Authentication"])
app.include_router(users_router, prefix="/api/v1/users", tags=["Users"])
app.include_router(jobs_router, prefix="/api/v1/jobs", tags=["Jobs"])
app.include_router(application_router, prefix="/api/v1/applications", tags=["Applications"])
app.include_router(resume_router, prefix="/api/v1/resumes", tags=["Resumes"])
app.include_router(cover_letter_router, prefix="/api/v1/cover-letters", tags=["Cover Letters"])
app.include_router(company_router, prefix="/api/v1/companies", tags=["Companies"])
app.include_router(screening_router, prefix="/api/v1/screening", tags=["Screening"])
app.include_router(interview_router, prefix="/api/v1/interviews", tags=["Interviews"])
app.include_router(automation_router, prefix="/api/v1/automation", tags=["Automation"])
app.include_router(notification_router, prefix="/api/v1/notifications", tags=["Notifications"])
app.include_router(subscription_router, prefix="/api/v1/subscriptions", tags=["Subscriptions"])
app.include_router(integration_router, prefix="/api/v1/integrations", tags=["Integrations"])
app.include_router(audit_router, prefix="/api/v1/audit", tags=["Admin"])
app.include_router(ai_proxy_router, prefix="/api/v1/ai", tags=["AI Proxy"])
app.include_router(ai_usage_router, prefix="/api/v1/ai-usage", tags=["AI"])
app.include_router(search_history_router, prefix="/api/v1/search-history", tags=["Search"])


# --------------------------------------------------------------------------- #
# Analytics (KPI Dashboard) - direct routes to avoid circular imports
# --------------------------------------------------------------------------- #
@app.get("/api/v1/analytics", response_model=schemas.DashboardStatsRead)
def get_dashboard_stats(
    current: dict = Depends(dependency.get_current_user),
    from_date: Optional[date] = Query(None, description="Start date (YYYY-MM-DD)"),
    to_date: Optional[date] = Query(None, description="End date (YYYY-MM-DD)"),
    db: Session = Depends(get_db),
):
    """Get all dashboard KPIs for the authenticated user."""
    stats = analytics.get_dashboard_stats(db, current["user"].id, from_date, to_date)
    return stats


@app.get("/api/v1/analytics/jobs-trend", response_model=List[schemas.TrendTrendRead])
def get_jobs_trend(
    current: dict = Depends(dependency.get_current_user),
    period: str = Query("weekly", description="weekly | monthly | daily"),
    from_date: Optional[date] = Query(None, description="Start date (YYYY-MM-DD)"),
    to_date: Optional[date] = Query(None, description="End date (YYYY-MM-DD)"),
    db: Session = Depends(get_db),
):
    """Get job discovery trend data."""
    data = analytics.get_jobs_trend(db, current["user"].id, period, from_date, to_date)
    return data


@app.get("/api/v1/analytics/status-distribution", response_model=List[schemas.StatusDistributionRead])
def get_application_status_distribution(
    current: dict = Depends(dependency.get_current_user),
    from_date: Optional[date] = Query(None, description="Start date (YYYY-MM-DD)"),
    to_date: Optional[date] = Query(None, description="End date (YYYY-MM-DD)"),
    db: Session = Depends(get_db),
):
    """Get application status distribution."""
    data = analytics.get_application_status_distribution(db, current["user"].id, from_date, to_date)
    return data


@app.get("/api/v1/analytics/match-score-distribution", response_model=List[schemas.MatchScoreDistributionRead])
def get_match_score_distribution(
    current: dict = Depends(dependency.get_current_user),
    bins: int = Query(5, ge=1, le=20),
    from_date: Optional[date] = Query(None, description="Start date (YYYY-MM-DD)"),
    to_date: Optional[date] = Query(None, description="End date (YYYY-MM-DD)"),
    db: Session = Depends(get_db),
):
    """Get job match score distribution."""
    data = analytics.get_match_score_distribution(db, current["user"].id, bins, from_date, to_date)
    return data


@app.get("/api/v1/analytics/applications-by-company", response_model=List[schemas.CompanyDistributionRead])
def get_applications_by_company(
    current: dict = Depends(dependency.get_current_user),
    top_n: int = Query(10, ge=1, le=50),
    from_date: Optional[date] = Query(None, description="Start date (YYYY-MM-DD)"),
    to_date: Optional[date] = Query(None, description="End date (YYYY-MM-DD)"),
    db: Session = Depends(get_db),
):
    """Get applications by company."""
    data = analytics.get_applications_by_company(db, current["user"].id, top_n, from_date, to_date)
    return data

# Custom error payloads for a clean, documented API
@app.exception_handler(security.PolicyViolation)
async def policy_handler(request, exc):
    return JSONResponse(status_code=403, content={"detail": str(exc), "code": "policy_violation"})


@app.get("/", include_in_schema=False)
async def root():
    return {
        "service": settings.PROJECT_NAME,
        "version": settings.VERSION,
        "environment": settings.ENVIRONMENT,
        "docs": "/docs",
        "openapi": "/openapi.json",
    }
