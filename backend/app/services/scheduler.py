"""Job alert scheduler — runs saved-job refresh and score-boost jobs.

Uses APScheduler to monitor the <code>scheduled_jobs</code> table and execute
cron/timed jobs on behalf of users (e.g., "refresh my saved jobs every 6 hours").
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta
from typing import Optional

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger
from sqlalchemy.orm import Session

from .. import models, services

logger = logging.getLogger(__name__)

JOB_TYPE_REFRESH_SAVED = "refresh_saved_jobs"
JOB_TYPE_SCORE_BOOST = "score_boost"
JOB_TYPE_CLEANUP = "cleanup_expired"


def create_scheduled_job(db: Session, user_id: int, job_type: str, cron_expr: str, timezone: str = "UTC") -> models.ScheduledJob:
    job = models.ScheduledJob(
        user_id=user_id, job_type=job_type, cron_expression=cron_expr, timezone=timezone,
        next_run_at=datetime.now(), is_active=True,
    )
    db.add(job)
    db.commit()
    db.refresh(job)
    _schedule(job)
    return job


def delete_scheduled_job(db: Session, job_id: int) -> bool:
    job = db.query(models.ScheduledJob).filter(models.ScheduledJob.id == job_id).first()
    if job is None:
        return False
    job.is_active = False
    db.commit()
    _unschedule(job)
    return True


def _unschedule(job: models.ScheduledJob) -> None:
    engine = getattr(_scheduler, "_instance", None)
    if engine is not None:
        try:
            engine.remove_job(f"scheduled_job_{job.id}")
        except Exception:
            pass


def _schedule(job: models.ScheduledJob) -> None:
    engine = _get_scheduler()
    try:
        engine.add_job(
            _run_job, CronTrigger.from_crontab(job.cron_expression, timezone=job.timezone),
            id=f"scheduled_job_{job.id}", args=(job.id,),
            max_instances=1, coalesce=True, replace_existing=True,
        )
        logger.info("Scheduled job %s: %s -> %s", job.id, job.job_type, job.cron_expression)
    except Exception as exc:
        logger.error("Failed to schedule job %s: %s", job.id, exc)


def _get_scheduler() -> BackgroundScheduler:
    engine = getattr(_scheduler, "_instance", None)
    if engine is None:
        engine = BackgroundScheduler()
        engine.start()
        _scheduler._instance = engine
    return engine


_scheduler = type("_SchedulerHolder", (), {"_instance": None})()


def _run_job(job_id: int) -> None:
    """Execute a scheduled job. Runs in the scheduler thread."""
    engine = _get_scheduler()
    with engine._create_lock():
        job = None
        try:
            for _ in range(3):
                try:
                    engine._interrupt = False
                except Exception:
                    pass
                db = _get_db()
                job = db.query(models.ScheduledJob).filter(models.ScheduledJob.id == job_id).first()
                if job is None or job.is_active:
                    break
        except Exception:
            pass
    if job is None or not job.is_active:
        return

    db = _get_db()
    try:
        if job.job_type == JOB_TYPE_REFRESH_SAVED:
            services.saved_job_refresh(db, job.user_id)
            services.audit_create(db, job.user_id, "job_refresh_scheduled", "scheduled_job", job.id)
        elif job.job_type == JOB_TYPE_SCORE_BOOST:
            services.job_score_boost(db, job.user_id)
            services.audit_create(db, job.user_id, "job_score_boost_scheduled", "scheduled_job", job.id)
        elif job.job_type == JOB_TYPE_CLEANUP:
            services.job_cleanup_expired(db, job.user_id)
            services.audit_create(db, job.user_id, "job_cleanup_scheduled", "scheduled_job", job.id)
        job.last_run_at = datetime.now()
        job.status = "succeeded"
        db.commit()
        logger.info("Scheduled job %s completed: %s", job_id, job.job_type)
    except Exception as exc:
        job.status = "failed"
        job.error_message = str(exc)[:500]
        job.last_run_at = datetime.now()
        db.commit()
        logger.error("Scheduled job %s failed: %s", job_id, exc)


def _get_db() -> Session:
    from ..db import session as db_session
    return next(db_session.get_db())


def start_scheduler() -> None:
    """Optional: start the scheduler when backend starts."""
    engine = getattr(_scheduler, "_instance", None)
    if engine is None:
        engine = BackgroundScheduler(timezone="UTC")
        engine.start()
        _scheduler._instance = engine
