"""Analytics / dashboard router.

Inspects and verifies all analytics endpoints against persisted test data.
Calculates real aggregates (no duplicate counting), honours user-level data
isolation, and supports date range filters.
"""

from __future__ import annotations

from datetime import date
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Query, HTTPException, status
from sqlalchemy import case, desc, func, text
from sqlalchemy.orm import Session

from .. import models, schemas
from ..core import dependency
from ..db import session as db_session

router = APIRouter(prefix="", tags=["Analytics"])


from ..db.session import get_db


def _parse_date(value: Optional[str]) -> Optional[date]:
    if not value:
        return None
    try:
        return date.fromisoformat(value)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid date {value!r}; use YYYY-MM-DD",
        ) from exc


def _date_filter(db: Session, table: Any, column: Any, start: Optional[date], end: Optional[date]) -> Any:
    q = db.query(table)
    if start is not None:
        q = q.filter(column >= start)
    if end is not None:
        q = q.filter(column <= end)
    return q


@router.get("/dashboard")
def analytics_dashboard(
    current: dict = Depends(dependency.get_current_user),
    db: Session = Depends(get_db),
    start_date: Optional[str] = Query(None, alias="start_date"),
    end_date: Optional[str] = Query(None, alias="end_date"),
):
    """Return dashboard analytics for the authenticated user.

    All user-scoped aggregates (saved jobs, applications, interviews,
    match scores, application trends) are filtered to the current user.
    The total jobs count reflects the canonical job registry; per-user
    isolation applies to user-owned records.
    """
    start = _parse_date(start_date)
    end = _parse_date(end_date)

    user_id = current["user"].id

    # --- Registry totals -----------------------------------------------------
    total_jobs = (
        db.query(func.count(models.Job.id))
        .filter(models.Job.is_deleted != True, models.Job.job_status != "deleted")  # noqa: E712
        .scalar()
        or 0
    )

    # --- User-scoped aggregates ---------------------------------------------
    saved_query = (
        db.query(func.count(models.SavedJob.id))
        .filter(
            models.SavedJob.user_id == user_id,
            models.SavedJob.is_deleted != True,  # noqa: E712
        )
    )
    if start is not None:
        saved_query = saved_query.filter(models.SavedJob.saved_at >= start)
    if end is not None:
        saved_query = saved_query.filter(models.SavedJob.saved_at <= end)
    saved_jobs = saved_query.scalar() or 0

    app_query = (
        db.query(func.count(models.Application.id))
        .filter(
            models.Application.user_id == user_id,
            models.Application.is_deleted != True,  # noqa: E712
        )
    )
    if start is not None:
        app_query = app_query.filter(models.Application.submission_date >= start)
    if end is not None:
        app_query = app_query.filter(models.Application.submission_date <= end)
    applications_total = app_query.scalar() or 0

    applications_by_status = (
        db.query(models.Application.status, func.count(models.Application.id))
        .filter(
            models.Application.user_id == user_id,
            models.Application.is_deleted != True,  # noqa: E712
        )
        .group_by(models.Application.status)
    )
    if start is not None:
        applications_by_status = applications_by_status.filter(models.Application.submission_date >= start)
    if end is not None:
        applications_by_status = applications_by_status.filter(models.Application.submission_date <= end)
    applications_by_status = {str(row[0]): row[1] for row in applications_by_status.all()}

    interviews = (
        db.query(func.count(models.InterviewRecord.id))
        .filter(
            models.InterviewRecord.user_id == user_id,
            models.InterviewRecord.is_deleted != True,  # noqa: E712
        )
    ).scalar() or 0

    rejections = (
        db.query(func.count(models.Application.id))
        .filter(
            models.Application.user_id == user_id,
            models.Application.status == "Rejected",
            models.Application.is_deleted != True,  # noqa: E712
        )
    ).scalar() or 0

    # --- Application trends (grouped by submission date) ---------------------
    trend_query = (
        db.query(
            models.Application.submission_date,
            func.count(models.Application.id),
        )
        .filter(
            models.Application.user_id == user_id,
            models.Application.is_deleted != True,  # noqa: E712
        )
    )
    if start is not None:
        trend_query = trend_query.filter(models.Application.submission_date >= start)
    if end is not None:
        trend_query = trend_query.filter(models.Application.submission_date <= end)
    trend_query = trend_query.group_by(models.Application.submission_date).order_by(models.Application.submission_date)

    def _iso(d: Any) -> Optional[str]:
        if d is None:
            return None
        return d.date().isoformat() if hasattr(d, "date") else str(d)

    application_trends = [{"date": _iso(row[0]), "count": row[1]} for row in trend_query.all()]

    # --- Match-score distribution --------------------------------------------
    bucket_expr = case(
        (models.JobMatchScore.match_score < 40, 0),
        (models.JobMatchScore.match_score < 80, 40),
        else_=80,
    )
    dist_query = (
        db.query(
            bucket_expr,
            func.count(models.JobMatchScore.id),
        )
        .filter(
            models.JobMatchScore.user_id == user_id,
            models.JobMatchScore.is_deleted != True,  # noqa: E712
        )
    )
    if start is not None or end is not None:
        dist_query = dist_query.join(models.JobMatchScore.job).filter(models.Job.is_deleted != True)  # noqa: E712
        if start is not None:
            dist_query = dist_query.filter(models.Job.posted_date >= start)
        if end is not None:
            dist_query = dist_query.filter(
                (models.Job.expires_date.is_(None)) | (models.Job.expires_date <= end)
            )
    dist_query = dist_query.group_by(bucket_expr).order_by(bucket_expr)
    buckets = {str(b): 0 for b in range(0, 100, 40)}
    for row in dist_query.all():
        buckets[str(int(row[0]))] = row[1]
    match_score_distribution = buckets

    # --- Applications by company ---------------------------------------------
    company_query = (
        db.query(models.Company.name, func.count(models.Application.id))
        .outerjoin(models.Application.job)
        .outerjoin(models.Company, models.Job.company)
        .filter(
            models.Application.user_id == user_id,
            models.Application.is_deleted != True,  # noqa: E712
        )
    )
    if start is not None:
        company_query = company_query.filter(models.Application.submission_date >= start)
    if end is not None:
        company_query = company_query.filter(models.Application.submission_date <= end)
    company_query = company_query.group_by(models.Company.name).order_by(desc(func.count(models.Application.id)), models.Company.name)
    applications_by_company = [
        {"company": (str(row[0]) if row[0] else "Unknown"), "count": row[1]}
        for row in company_query.all()
    ]

    # --- Job status distribution (registry) -----------------------------------
    status_distribution = (
        db.query(models.Job.job_status, func.count(models.Job.id))
        .filter(models.Job.is_deleted != True, models.Job.job_status != "deleted")  # noqa: E712
        .group_by(models.Job.job_status)
    )
    if start is not None:
        status_distribution = status_distribution.filter(models.Job.posted_date >= start)
    if end is not None:
        status_distribution = status_distribution.filter(
            (models.Job.expires_date.is_(None)) | (models.Job.expires_date <= end)
        )
    status_distribution = {str(row[0]): row[1] for row in status_distribution.all()}

    ai_usage_count = (
        db.query(func.count(models.AIUsageLog.id))
        .filter(models.AIUsageLog.user_id == user_id)
        .scalar()
        or 0
    )

    upcoming_reminders = (
        db.query(func.count(models.Application.id))
        .filter(
            models.Application.user_id == user_id,
            models.Application.is_deleted != True,  # noqa: E712
            models.Application.reminder_at.isnot(None),
        )
        .scalar()
        or 0
    )

    recent_events = (
        db.query(models.ApplicationEvent)
        .join(models.Application, models.Application.id == models.ApplicationEvent.application_id)
        .filter(
            models.Application.user_id == user_id,
            models.Application.is_deleted != True,  # noqa: E712
        )
        .order_by(models.ApplicationEvent.id.desc())
        .limit(10)
        .all()
    )
    recent_activity = [
        {
            "id": ev.id,
            "application_id": ev.application_id,
            "event_type": ev.event_type,
            "payload": ev.payload,
            "occurred_at": _iso(ev.occurred_at),
        }
        for ev in recent_events
    ]

    funnel = [
        {"stage": "Saved", "count": saved_jobs},
        {"stage": "Applied", "count": applications_by_status.get("Applied", 0)},
        {"stage": "Screening", "count": applications_by_status.get("Screening", 0)},
        {"stage": "Interview", "count": applications_by_status.get("Interview", 0) or interviews},
        {"stage": "Offer", "count": applications_by_status.get("Offer", 0)},
    ]

    return {
        "user_id": user_id,
        "total_jobs": total_jobs,
        "saved_jobs": saved_jobs,
        "applications": {
            "total": applications_total,
            "by_status": applications_by_status,
        },
        "interviews": interviews,
        "rejections": rejections,
        "ai_usage_count": ai_usage_count,
        "upcoming_reminders": upcoming_reminders,
        "recent_activity": recent_activity,
        "application_funnel": funnel,
        "application_trends": application_trends,
        "match_score_distribution": match_score_distribution,
        "applications_by_company": applications_by_company,
        "status_distribution": status_distribution,
        "date_filters": {"start": start_date or None, "end": end_date or None},
    }
