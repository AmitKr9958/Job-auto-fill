"""Application + screening + interview + automation services."""

from __future__ import annotations

from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy import and_
from sqlalchemy.orm import Session

from .. import models, schemas
from ..config import settings


def application_list_by_user(db: Session, user_id: int, page: int = 1, page_size: int = 50) -> Tuple[List[models.Application], int]:
    q = db.query(models.Application).filter(models.Application.user_id == user_id)  # noqa: E712
    total = q.count()
    return q.offset((page - 1) * page_size).limit(page_size).all(), total


def application_get_by_job(db: Session, user_id: int, job_id: int) -> Optional[models.Application]:
    return db.query(models.Application).filter(and_(models.Application.user_id == user_id, models.Application.job_id == job_id)).first()  # noqa: E712


def application_create(db: Session, user_id: int, obj_in: schemas.ApplicationCreate) -> models.Application:
    app = models.Application(user_id=user_id, **obj_in.model_dump())
    db.add(app)
    return app


def application_update(db: Session, db_app: models.Application, payload: schemas.ApplicationUpdate) -> models.Application:
    for field, value in payload.model_dump(exclude_none=True).items():
        setattr(db_app, field, value)
    return db_app


def application_mark_submitted(db: Session, user_id: int, job_id: int, payload: Dict[str, Any]) -> models.Application:
    app = application_get_by_job(db, user_id, job_id)
    if app is None:
        app = application_create(db, user_id, schemas.ApplicationCreate(job_id=job_id, **payload))
    else:
        for k, v in payload.items():
            if hasattr(app, k):
                setattr(app, k, v)
    app.status = "Applied"
    app.submission_date = payload.get("submission_date") or app.submission_date
    db.add(app)
    return app


def application_create_event(db: Session, application_id: int, event_type: str, payload: Optional[Dict] = None) -> models.ApplicationEvent:
    ev = models.ApplicationEvent(application_id=application_id, event_type=event_type, payload=payload)
    db.add(ev)
    return ev


# --------------------------------------------------------------------------- #
# Screening
# --------------------------------------------------------------------------- #
def screening_q_get_by_job(db: Session, job_id: int) -> List[models.ScreeningQuestion]:
    return db.query(models.ScreeningQuestion).filter(models.ScreeningQuestion.job_id == job_id).all()


def screening_a_add(db: Session, application_id: int, question_id: int, answer_text: str = "") -> models.ScreeningAnswer:
    a = models.ScreeningAnswer(application_id=application_id, question_id=question_id, answer_text=answer_text)
    db.add(a)
    return a


# --------------------------------------------------------------------------- #
# Interview
# --------------------------------------------------------------------------- #
def interview_list_by_user(db: Session, user_id: int) -> List[models.InterviewRecord]:
    return db.query(models.InterviewRecord).filter(models.InterviewRecord.user_id == user_id).all()


def interview_create(db: Session, user_id: int, obj_in: schemas.InterviewRecordCreate) -> models.InterviewRecord:
    ir = models.InterviewRecord(user_id=user_id, **obj_in.model_dump())
    db.add(ir)
    return ir


# --------------------------------------------------------------------------- #
# Automation
# --------------------------------------------------------------------------- #
def automation_task_create(db: Session, user_id: int, task_type: str, payload_json: Optional[str] = None) -> models.AutomationTask:
    t = models.AutomationTask(user_id=user_id, task_type=task_type, payload_json=payload_json or "{}", status="queued")
    db.add(t)
    return t


def automation_log_add(db: Session, task_id: int, level: str, message: str, payload: Optional[Dict] = None) -> models.AutomationLog:
    log = models.AutomationLog(task_id=task_id, level=level, message=message, payload_json=payload)
    db.add(log)
    return log


# --------------------------------------------------------------------------- #
# Notifications
# --------------------------------------------------------------------------- #
def notification_prefs_list(db: Session, user_id: int) -> List[models.NotificationPreference]:
    return db.query(models.NotificationPreference).filter(models.NotificationPreference.user_id == user_id).all()


def notification_preference_upsert(db: Session, user_id: int, channel: str, is_enabled: bool = True, frequency: str = "immediate") -> models.NotificationPreference:
    np = db.query(models.NotificationPreference).filter(models.NotificationPreference.user_id == user_id, models.NotificationPreference.channel == channel).first()
    if np is None:
        np = models.NotificationPreference(user_id=user_id, channel=channel, is_enabled=is_enabled, frequency=frequency)
        db.add(np)
    else:
        np.is_enabled = is_enabled
        np.frequency = frequency
    return np


def notification_list(db: Session, user_id: int, limit: int = 50) -> List[models.Notification]:
    return db.query(models.Notification).filter(models.Notification.user_id == user_id, models.Notification.is_deleted != True).order_by(models.Notification.created_at.desc()).limit(limit).all()  # noqa: E712


def notification_mark_read(db: Session, user_id: int, notif_id: int) -> Optional[models.Notification]:
    n = db.query(models.Notification).filter(models.Notification.id == notif_id, models.Notification.user_id == user_id).first()
    if n:
        n.is_read = True
    return n


# --------------------------------------------------------------------------- #
# Subscription
# --------------------------------------------------------------------------- #
def subscription_get_by_user(db: Session, user_id: int) -> Optional[models.Subscription]:
    return db.query(models.Subscription).filter(models.Subscription.user_id == user_id).first()


def subscription_upsert(db: Session, user_id: int, plan: str = "freelance", status: str = "active") -> models.Subscription:
    sub = subscription_get_by_user(db, user_id)
    if sub is None:
        sub = models.Subscription(user_id=user_id, plan=plan, status=status)
        db.add(sub)
    else:
        sub.plan = plan
        sub.status = status
    return sub


# --------------------------------------------------------------------------- #
# Integrations
# --------------------------------------------------------------------------- #
def integration_get_by_user_and_platform(db: Session, user_id: int, platform: str) -> Optional[models.UserIntegration]:
    return db.query(models.UserIntegration).filter(models.UserIntegration.user_id == user_id, models.UserIntegration.platform == platform).first()


def integration_upsert(db: Session, user_id: int, platform: str, **kw) -> models.UserIntegration:
    i = integration_get_by_user_and_platform(db, user_id, platform)
    if i is None:
        i = models.UserIntegration(user_id=user_id, platform=platform, **kw)
        db.add(i)
    else:
        for k, v in kw.items():
            setattr(i, k, v)
    return i


# --------------------------------------------------------------------------- #
# Audit
# --------------------------------------------------------------------------- #
def audit_create(db: Session, user_id: Optional[int], action: str, entity_type: str, entity_id: int, **kw) -> models.AuditLog:
    a = models.AuditLog(user_id=user_id, action=action, entity_type=entity_type, entity_id=entity_id, **kw)
    db.add(a)
    return a


# --------------------------------------------------------------------------- #
# AI usage metering
# --------------------------------------------------------------------------- #
def ai_usage_add(db: Session, user_id: int, usage_type: str, provider: str, model: Optional[str], prompt_tokens: int, completion_tokens: int, latency_seconds: Optional[float], cost_usd: Optional[float]) -> models.AIUsageLog:
    u = models.AIUsageLog(
        user_id=user_id, usage_type=usage_type, provider=provider, model=model or "",
        prompt_tokens=prompt_tokens, completion_tokens=completion_tokens,
        total_tokens=prompt_tokens + completion_tokens, latency_seconds=latency_seconds, cost_usd=cost_usd,
    )
    db.add(u)
    return u


# --------------------------------------------------------------------------- #
# Job search history
# --------------------------------------------------------------------------- #
def search_history_add(db: Session, user_id: int, query: str, filters_json: Optional[str] = None, result_count: int = 0) -> models.JobSearchHistory:
    h = models.JobSearchHistory(user_id=user_id, query=query, filters_json=filters_json or "{}", result_count=result_count)
    db.add(h)
    return h


# --------------------------------------------------------------------------- #
# Job alert scheduler
# --------------------------------------------------------------------------- #
def scheduled_job_list(db: Session, user_id: int, active_only: bool = True) -> List[models.ScheduledJob]:
    q = db.query(models.ScheduledJob).filter(models.ScheduledJob.user_id == user_id)
    if active_only:
        q = q.filter(models.ScheduledJob.is_active == True)
    return q.order_by(models.ScheduledJob.created_at.desc()).all()


def scheduled_job_create(db: Session, user_id: int, job_type: str, cron_expr: str, timezone: str = "UTC") -> models.ScheduledJob:
    job = models.ScheduledJob(user_id=user_id, job_type=job_type, cron_expression=cron_expr, timezone=timezone)
    db.add(job)
    db.commit()
    db.refresh(job)
    return job


def scheduled_job_delete(db: Session, job_id: int) -> bool:
    job = db.query(models.ScheduledJob).filter(models.ScheduledJob.id == job_id).first()
    if job is None:
        return False
    job.is_active = False
    db.commit()
    return True


def saved_job_refresh(db: Session, user_id: int) -> int:
    """Refresh all active saved jobs: re-fetch listings, remove expired listings."""
    from .. import models, services as srv
    saved = db.query(models.SavedJob).filter(
        models.SavedJob.user_id == user_id, models.SavedJob.is_active == True
    ).all()
    refreshed = 0
    for sj in saved:
        if sj.auto_refresh:
            refreshes = _refresh_one_saved(db, sj)
            refreshed += refreshes
    return refreshed


def _refresh_one_saved(db: Session, sj: models.SavedJob) -> int:
    refreshed = 0
    if sj.source == "manual":
        # For manually saved jobs, re-fetch the original URL
        job = db.query(models.Job).filter(models.Job.id == sj.job_id).first()
        if job and job.is_active:
            refreshed += 1
            # Log a refresh event
            if sj.user_id:
                audit_create(db, sj.user_id, "job_refreshed", "saved_job", sj.id)
            return refreshed


def job_score_boost(db: Session, user_id: int) -> int:
    """Recompute match scores for recently updated jobs."""
    from .. import models
    from ..services.match import upsert_match
    from datetime import datetime, timedelta

    cutoff = datetime.now() - timedelta(hours=24)
    updated = db.query(models.Job).filter(
        models.Job.user_id == user_id,
        models.Job.updated_at != None,
        models.Job.updated_at >= cutoff,
    ).all()
    boosted = 0
    for j in updated:
        candidate = db.query(models.JobCandidate).filter(
            models.JobCandidate.user_id == user_id, models.JobCandidate.job_id == j.id
        ).first()
        if candidate:
            upsert_match(db, j, candidate.to_dict())
            boosted += 1
    return boosted


def job_cleanup_expired(db: Session, user_id: int) -> int:
    """Deactivate expired / irrelevant jobs."""
    from .. import models
    from datetime import datetime, timedelta

    cutoff = datetime.now() - timedelta(days=7)
    expired = db.query(models.Job).filter(
        models.Job.user_id == user_id,
        models.Job.updated_at != None,
        models.Job.updated_at < cutoff,
    ).all()
    for j in expired:
        j.is_active = False
    db.commit()
    return len(expired)
