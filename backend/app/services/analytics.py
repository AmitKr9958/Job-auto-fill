"""Analytics service for the KPI dashboard.

Provides efficient aggregate queries for dashboard metrics without loading
the entire database into memory.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta
from typing import Any, Dict, List, Optional

from sqlalchemy import and_, func, select
from sqlalchemy.orm import Session

from ..db.models import (
    Application,
    Job,
    JobMatchScore,
    InterviewRecord,
)


def get_dashboard_stats(db: Session, user_id: int, from_date: Optional[date] = None, to_date: Optional[date] = None) -> Dict[str, Any]:
    """Get all dashboard KPIs in a single efficient query."""
    stats: Dict[str, Any] = {
        "jobsFound": 0,
        "jobsMatching": 0,
        "highMatch": 0,
        "applicationsSubmitted": 0,
        "applicationsInProgress": 0,
        "applicationsReviewRequired": 0,
        "applicationsFailed": 0,
        "applicationsWithdrawn": 0,
        "applicationsRejected": 0,
        "interviewsScheduled": 0,
        "interviewsCompleted": 0,
        "offers": 0,
        "rejections": 0,
        "avgMatchScore": 0.0,
        "conversionRate": 0.0,
        "interviewConversionRate": 0.0,
        "recentActivity": [],
        "from_date": from_date.isoformat() if from_date else None,
        "to_date": to_date.isoformat() if to_date else None,
    }

    # Filter by date range if provided
    job_filters = []
    if from_date:
        job_filters.append(Job.created_at >= from_date)
    if to_date:
        job_filters.append(Job.created_at <= to_date)

    # Jobs found: total jobs created by user
    stats["jobsFound"] = db.query(func.count(Job.id)).filter(
        Job.user_id == user_id
    ).scalar() or 0

    # Jobs matching: jobs with match score >= 40
    stats["jobsMatching"] = db.query(func.count(JobMatchScore.id)).join(
        Job, JobMatchScore.job_id == Job.id
    ).filter(
        Job.user_id == user_id,
        JobMatchScore.match_score >= 40.0,
    ).scalar() or 0

    # High match: jobs with match score >= 70
    stats["highMatch"] = db.query(func.count(JobMatchScore.id)).join(
        Job, JobMatchScore.job_id == Job.id
    ).filter(
        Job.user_id == user_id,
        JobMatchScore.match_score >= 70.0,
    ).scalar() or 0

    # Applications by status
    stats["applicationsSubmitted"] = db.query(func.count(Application.id)).filter(
        Application.user_id == user_id,
        Application.status.in_(["Applied", "Submitted"]),
    ).scalar() or 0

    stats["applicationsInProgress"] = db.query(func.count(Application.id)).filter(
        Application.user_id == user_id,
        Application.status.in_(["In Progress", "Review Required"]),
    ).scalar() or 0

    stats["applicationsReviewRequired"] = db.query(func.count(Application.id)).filter(
        Application.user_id == user_id,
        Application.status == "Review Required",
    ).scalar() or 0

    stats["applicationsFailed"] = db.query(func.count(Application.id)).filter(
        Application.user_id == user_id,
        Application.status == "Failed",
    ).scalar() or 0

    stats["applicationsWithdrawn"] = db.query(func.count(Application.id)).filter(
        Application.user_id == user_id,
        Application.status == "Withdrawn",
    ).scalar() or 0

    stats["applicationsRejected"] = db.query(func.count(Application.id)).filter(
        Application.user_id == user_id,
        Application.status == "Rejected",
    ).scalar() or 0

    # Interviews
    stats["interviewsScheduled"] = db.query(func.count(InterviewRecord.id)).filter(
        InterviewRecord.user_id == user_id,
        InterviewRecord.status.in_(["Scheduled", "Confirmed"]),
    ).scalar() or 0

    stats["interviewsCompleted"] = db.query(func.count(InterviewRecord.id)).filter(
        InterviewRecord.user_id == user_id,
        InterviewRecord.status.in_(["Completed", "Passed"]),
    ).scalar() or 0

    # Offers
    stats["offers"] = db.query(func.count(Application.id)).filter(
        Application.user_id == user_id,
        Application.status == "Offer",
    ).scalar() or 0

    # Rejections
    stats["rejections"] = db.query(func.count(Application.id)).filter(
        Application.user_id == user_id,
        Application.status == "Rejected",
    ).scalar() or 0

    # Average match score
    avg_score = db.query(func.avg(JobMatchScore.match_score)).join(
        Job, JobMatchScore.job_id == Job.id
    ).filter(
        Job.user_id == user_id,
        JobMatchScore.match_score != None,
    ).scalar()
    stats["avgMatchScore"] = round(avg_score or 0.0, 2)

    # Conversion rate
    submitted = stats["applicationsSubmitted"]
    interviews_completed = stats["interviewsCompleted"]
    if submitted > 0:
        stats["conversionRate"] = round((interviews_completed / submitted) * 100, 1)
    else:
        stats["conversionRate"] = 0.0

    # Interview conversion rate
    if submitted > 0:
        stats["interviewConversionRate"] = round((stats["interviewsScheduled"] / submitted) * 100, 1)
    else:
        stats["interviewConversionRate"] = 0.0

    return stats


def get_jobs_trend(db: Session, user_id: int, period: str = "weekly", from_date: Optional[date] = None, to_date: Optional[date] = None) -> List[Dict[str, Any]]:
    """Get job discovery trend data."""
    results = []

    if period == "weekly":
        # Get last 8 weeks
        weeks = []
        current = to_date or date.today()
        for _ in range(8):
            weeks.append(current)
            current -= timedelta(weeks=1)
        weeks.reverse()

        for w in weeks:
            start = w
            end = w + timedelta(days=6)
            count = db.query(func.count(Job.id)).filter(
                Job.user_id == user_id,
                Job.created_at >= start,
                Job.created_at <= end,
            ).scalar() or 0
            results.append({
                "week": start.isoformat(),
                "count": count,
            })
    elif period == "monthly":
        # Get last 12 months
        months = []
        current = to_date or date.today()
        for _ in range(12):
            months.append(current)
            current = current.replace(year=current.year - 1) if current.month == 1 else current.replace(month=current.month - 1)
        months.reverse()

        for m in months:
            start = m.replace(day=1)
            if m.month == 12:
                end = date(m.year + 1, 1, 1) - timedelta(days=1)
            else:
                end = date(m.year, m.month + 1, 1) - timedelta(days=1)
            count = db.query(func.count(Job.id)).filter(
                Job.user_id == user_id,
                Job.created_at >= start,
                Job.created_at <= end,
            ).scalar() or 0
            results.append({
                "month": start.isoformat(),
                "count": count,
            })
    else:
        # Default: daily
        days = []
        current = to_date or date.today()
        for _ in range(14):
            days.append(current)
            current -= timedelta(days=1)
        days.reverse()

        for d in days:
            start = d
            end = d + timedelta(days=1)
            count = db.query(func.count(Job.id)).filter(
                Job.user_id == user_id,
                Job.created_at >= start,
                Job.created_at <= end,
            ).scalar() or 0
            results.append({
                "date": start.isoformat(),
                "count": count,
            })

    return results


def get_application_status_distribution(db: Session, user_id: int, from_date: Optional[date] = None, to_date: Optional[date] = None) -> List[Dict[str, Any]]:
    """Get application status distribution."""
    statuses = ["Applied", "In Progress", "Review Required", "Failed", "Rejected", "Withdrawn", "Offer", "Pending"]
    result = []
    for s in statuses:
        count = db.query(func.count(Application.id)).filter(
            Application.user_id == user_id,
            Application.status == s,
        ).scalar() or 0
        if count > 0:
            result.append({
                "status": s,
                "count": count,
            })
    return result


def get_match_score_distribution(db: Session, user_id: int, bins: int = 5, from_date: Optional[date] = None, to_date: Optional[date] = None) -> List[Dict[str, Any]]:
    """Get job match score distribution."""
    result = []
    min_score = 0
    max_score = 100
    bin_size = max(1, int((max_score - min_score) / bins))

    for i in range(bins):
        bin_min = min_score + i * bin_size
        bin_max = min_score + (i + 1) * bin_size
        count = db.query(func.count(JobMatchScore.id)).join(
            Job, JobMatchScore.job_id == Job.id
        ).filter(
            Job.user_id == user_id,
            JobMatchScore.match_score >= bin_min,
            JobMatchScore.match_score < bin_max,
        ).scalar() or 0
        result.append({
            "range": f"{bin_min}-{bin_max}",
            "count": count,
        })
    return result


def get_applications_by_company(db: Session, user_id: int, top_n: int = 10, from_date: Optional[date] = None, to_date: Optional[date] = None) -> List[Dict[str, Any]]:
    """Get applications by company."""
    stmt = select(Application).filter(
        Application.user_id == user_id,
        Application.company != None,
    )
    if from_date:
        stmt = stmt.where(Application.updated_at >= from_date)
    if to_date:
        stmt = stmt.where(Application.updated_at <= to_date)
    stmt = stmt.group_by(Application.company).order_by(func.count(Application.id).desc()).limit(top_n)

    results = db.execute(stmt).all()
    return [{"company": row.company, "count": row._mapping.get("count", 0)} for row in results]
