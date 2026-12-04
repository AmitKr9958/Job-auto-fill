"""Application factory + entrypoint for AI JobPilot Pro backend."""

from __future__ import annotations

import logging
import os
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware

from . import config
from .config import settings
from .core import security
from .db.session import engine, get_db, SessionLocal
from .db.base import Base
from .api import (
    analytics_router, ai_proxy_router, ai_usage_router, application_router,
    audit_router, auth_router, automation_router, company_router,
    cover_letter_router, health_router, integration_router, interview_router,
    job_router, jobs_router, notification_router, resume_router,
    screening_router, search_history_router, subscription_router,
    tasks_router, users_router,
)

# --------------------------------------------------------------------------- #
# Logging
# --------------------------------------------------------------------------- #
logging.basicConfig(
    level=logging.INFO if settings.ENVIRONMENT == "development" else logging.WARNING,
    format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
)
logger = logging.getLogger("jobpilot.pro")
STARTED_AT = time.monotonic()

# A wildcard origin combined with credentialed requests is invalid and
# dangerous.  Fail closed in production instead of silently weakening CORS.
if "*" in settings.BACKEND_CORS_ORIGINS:
    if settings.ENVIRONMENT.lower() in {"production", "prod"}:
        raise RuntimeError(
            "Wildcard CORS is forbidden in production; configure explicit origins"
        )
    logger.warning("Wildcard CORS configured in a non-production environment")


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

    if settings.SCHEDULER_ENABLED:
        try:
            from .services.scheduler import start_scheduler

            start_scheduler()
            logger.info("Background scheduler started.")
        except Exception:
            logger.exception("Background scheduler failed to start.")
    else:
        logger.info("Background scheduler disabled (SCHEDULER_ENABLED=false).")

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

@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    response.headers.setdefault(
        "Permissions-Policy", "geolocation=(), microphone=(), camera=()"
    )
    if request.url.path.startswith(("/api/v1/auth", "/api/v1/users")):
        response.headers.setdefault("Cache-Control", "no-store")
    if settings.ENVIRONMENT.lower() in {"production", "prod"}:
        response.headers.setdefault(
            "Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload"
        )
    return response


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
app.include_router(analytics_router, prefix="/api/v1/analytics", tags=["Analytics"])
app.include_router(ai_usage_router, prefix="/api/v1/ai-usage", tags=["AI"])
app.include_router(ai_proxy_router, prefix="/api/v1/ai", tags=["AI Proxy"])
app.include_router(search_history_router, prefix="/api/v1/search-history", tags=["Search"])
app.include_router(tasks_router, prefix="/api/v1/tasks", tags=["Tasks"])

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


@app.get("/api/v1/version", tags=["System"])
async def version():
    """Deployment identity used to verify which commit is actually live."""
    commit = (
        os.environ.get("RENDER_GIT_COMMIT")
        or os.environ.get("VERCEL_GIT_COMMIT_SHA")
        or os.environ.get("GIT_COMMIT")
        or "unknown"
    )
    return {
        "service": settings.PROJECT_NAME,
        "version": settings.VERSION,
        "environment": settings.ENVIRONMENT,
        "commit": commit[:40],
        "render_service_id": os.environ.get("RENDER_SERVICE_ID", ""),
        "uptime_seconds": int(time.monotonic() - STARTED_AT),
    }
