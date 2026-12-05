"""Job alert scheduler — runs saved-job refresh, score boost, cleanup, and alert jobs.

Uses APScheduler BackgroundScheduler backed by the ``scheduled_jobs`` and
``scheduled_job_runs`` tables, with strict cron/timezone/job-type validation,
duplicate-execution guards, retries, and graceful shutdown.
"""

from __future__ import annotations

import logging
import threading
from datetime import datetime, timedelta, timezone as dt_timezone
from typing import Callable, List, Optional
from zoneinfo import ZoneInfo

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger
from sqlalchemy import or_, update

from .. import models
from . import system_services

logger = logging.getLogger(__name__)

JOB_TYPE_REFRESH_SAVED = "refresh_saved_jobs"
JOB_TYPE_SCORE_BOOST = "score_boost"
JOB_TYPE_CLEANUP = "cleanup_expired"
JOB_TYPE_SEND_ALERTS = "send_job_alerts"

ALLOWED_JOB_TYPES = {
    JOB_TYPE_REFRESH_SAVED,
    JOB_TYPE_SCORE_BOOST,
    JOB_TYPE_CLEANUP,
    JOB_TYPE_SEND_ALERTS,
}

MAX_RETRIES = 2
_STALE_LOCK_MINUTES = 15

_scheduler_lock = threading.Lock()
_scheduler_instance: Optional[BackgroundScheduler] = None


def validate_schedule(job_type: str, cron_expr: str, tz_name: str = "UTC") -> CronTrigger:
    if job_type not in ALLOWED_JOB_TYPES:
        raise ValueError(f"Unsupported job_type {job_type!r}")
    tz = ZoneInfo(tz_name.strip())
    return CronTrigger.from_crontab(cron_expr.strip(), timezone=tz)


def compute_next_run(cron_expr: str, tz_name: str = "UTC") -> Optional[datetime]:
    tz = ZoneInfo(tz_name.strip())
    trigger = CronTrigger.from_crontab(cron_expr.strip(), timezone=tz)
    now = datetime.now(tz)
    nxt = trigger.get_next_fire_time(None, now)
    if nxt is None:
        return None
    return nxt.astimezone(dt_timezone.utc)


def create_scheduled_job(
    db: Session,
    user_id: int,
    job_type: str,
    cron_expr: str,
    tz_name: str = "UTC",
) -> models.ScheduledJob:
    validate_schedule(job_type, cron_expr, tz_name)
    next_run = compute_next_run(cron_expr, tz_name)
    job = models.ScheduledJob(
        user_id=user_id,
        job_type=job_type,
        cron_expression=cron_expr.strip(),
        timezone=tz_name.strip(),
        status="queued",
        next_run_at=next_run,
        is_active=True,
    )
    db.add(job)
    db.commit()
    db.refresh(job)
    if is_running():
        _schedule(job)
    return job


def toggle_scheduled_job(db: Session, job_id: int, user_id: int) -> Optional[models.ScheduledJob]:
    job = (
        db.query(models.ScheduledJob)
        .filter(
            models.ScheduledJob.id == job_id,
            models.ScheduledJob.user_id == user_id,
            models.ScheduledJob.is_deleted != True,  # noqa: E712
        )
        .first()
    )
    if job is None:
        return None
    job.is_active = not job.is_active
    job.updated_at = datetime.now(dt_timezone.utc)
    if job.is_active:
        job.next_run_at = compute_next_run(job.cron_expression, job.timezone)
    db.commit()
    db.refresh(job)
    if job.is_active and is_running():
        _schedule(job)
    else:
        _unschedule(job)
    return job


def delete_scheduled_job(db: Session, job_id: int, user_id: int) -> bool:
    job = (
        db.query(models.ScheduledJob)
        .filter(
            models.ScheduledJob.id == job_id,
            models.ScheduledJob.user_id == user_id,
            models.ScheduledJob.is_deleted != True,  # noqa: E712
        )
        .first()
    )
    if job is None:
        return False
    job.is_active = False
    job.status = "disabled"
    job.updated_at = datetime.now(dt_timezone.utc)
    job.soft_delete()
    db.commit()
    _unschedule(job)
    return True


def list_job_runs(
    db: Session,
    *,
    job_id: int,
    user_id: int,
    limit: int = 25,
) -> List[models.ScheduledJobRun]:
    return (
        db.query(models.ScheduledJobRun)
        .filter(
            models.ScheduledJobRun.scheduled_job_id == job_id,
            models.ScheduledJobRun.user_id == user_id,
        )
        .order_by(models.ScheduledJobRun.id.desc())
        .limit(limit)
        .all()
    )


def _unschedule(job: models.ScheduledJob) -> None:
    with _scheduler_lock:
        engine = _scheduler_instance
    if engine is not None:
        try:
            engine.remove_job(f"scheduled_job_{job.id}")
        except Exception:
            pass


def _schedule(job: models.ScheduledJob) -> None:
    engine = _get_scheduler()
    try:
        trigger = validate_schedule(job.job_type, job.cron_expression, job.timezone)
        engine.add_job(
            _run_job,
            trigger,
            id=f"scheduled_job_{job.id}",
            args=(job.id,),
            max_instances=1,
            coalesce=True,
            replace_existing=True,
        )
        logger.info("Scheduled job %s: %s -> %s", job.id, job.job_type, job.cron_expression)
    except Exception as exc:
        logger.error("Failed to schedule job %s: %s", job.id, type(exc).__name__)


def _get_scheduler() -> BackgroundScheduler:
    global _scheduler_instance
    with _scheduler_lock:
        if _scheduler_instance is None:
            _scheduler_instance = BackgroundScheduler(timezone=dt_timezone.utc)
            _scheduler_instance.start()
        return _scheduler_instance


def is_running() -> bool:
    with _scheduler_lock:
        return bool(_scheduler_instance is not None and _scheduler_instance.running)


def _execute_job_action(db: Session, job: models.ScheduledJob) -> int:
    if job.job_type == JOB_TYPE_REFRESH_SAVED:
        affected = system_services.saved_job_refresh(db, job.user_id)
        system_services.audit_create(db, job.user_id, "job_refresh_scheduled", "scheduled_job", job.id)
        return affected
    if job.job_type == JOB_TYPE_SCORE_BOOST:
        affected = system_services.job_score_boost(db, job.user_id)
        system_services.audit_create(db, job.user_id, "job_score_boost_scheduled", "scheduled_job", job.id)
        return affected
    if job.job_type == JOB_TYPE_CLEANUP:
        affected = system_services.job_cleanup_expired(db, job.user_id)
        system_services.audit_create(db, job.user_id, "job_cleanup_scheduled", "scheduled_job", job.id)
        return affected
    if job.job_type == JOB_TYPE_SEND_ALERTS:
        affected = system_services.job_alert_digest(db, job.user_id)
        system_services.audit_create(db, job.user_id, "job_alerts_scheduled", "scheduled_job", job.id)
        return affected
    raise ValueError(f"Unsupported job_type {job.job_type!r}")


def run_job_once(
    job_id: int,
    *,
    db_factory: Optional[Callable[[], Session]] = None,
    max_retries: int = MAX_RETRIES,
) -> bool:
    """Execute one scheduled job with duplicate-execution guard, retries, and run history."""
    factory = db_factory or _get_db
    db = factory()
    try:
        now = datetime.now(dt_timezone.utc)
        stale_cutoff = now - timedelta(minutes=_STALE_LOCK_MINUTES)
        # Atomic duplicate-execution claim across workers using SQL UPDATE.
        claim = db.execute(
            update(models.ScheduledJob)
            .where(
                models.ScheduledJob.id == job_id,
                models.ScheduledJob.is_active == True,  # noqa: E712
                models.ScheduledJob.is_deleted != True,  # noqa: E712
                or_(
                    models.ScheduledJob.status != "running",
                    models.ScheduledJob.updated_at.is_(None),
                    models.ScheduledJob.updated_at < stale_cutoff,
                ),
            )
            .values(status="running", updated_at=now)
        )
        if claim.rowcount == 0:
            db.rollback()
            logger.info("Skipping scheduled job %s: inactive, deleted, or already running", job_id)
            return False
        db.commit()

        job = db.query(models.ScheduledJob).filter(models.ScheduledJob.id == job_id).first()
        if job is None:
            return False

        last_exc: Optional[Exception] = None
        for attempt in range(1, max_retries + 2):
            run_row = models.ScheduledJobRun(
                scheduled_job_id=job.id,
                user_id=job.user_id,
                job_type=job.job_type,
                status="running",
                attempt=attempt,
                started_at=datetime.now(dt_timezone.utc),
            )
            db.add(run_row)
            db.commit()
            db.refresh(run_row)

            try:
                affected = _execute_job_action(db, job)
                done_at = datetime.now(dt_timezone.utc)
                run_row.status = "succeeded"
                run_row.affected_count = int(affected or 0)
                run_row.completed_at = done_at

                job.last_run_at = done_at
                job.updated_at = done_at
                job.next_run_at = compute_next_run(job.cron_expression, job.timezone)
                job.status = "succeeded"
                job.error_message = None
                job.run_count = int(job.run_count or 0) + 1
                db.commit()
                return True
            except Exception as exc:
                last_exc = exc
                db.rollback()
                err_name = type(exc).__name__[:500]
                done_at = datetime.now(dt_timezone.utc)
                run_rec = db.query(models.ScheduledJobRun).filter(models.ScheduledJobRun.id == run_row.id).first()
                if run_rec is not None:
                    run_rec.status = "failed"
                    run_rec.error_message = err_name
                    run_rec.completed_at = done_at
                    db.commit()
                job = db.query(models.ScheduledJob).filter(models.ScheduledJob.id == job_id).first()
                if job is None:
                    return False

        job.status = "failed"
        job.error_message = (type(last_exc).__name__ if last_exc else "UnknownError")[:500]
        fail_at = datetime.now(dt_timezone.utc)
        job.last_run_at = fail_at
        job.updated_at = fail_at
        try:
            job.next_run_at = compute_next_run(job.cron_expression, job.timezone)
        except Exception:
            pass
        job.failure_count = int(job.failure_count or 0) + 1
        db.commit()
        return False
    finally:
        db.close()


def _run_job(job_id: int) -> None:
    run_job_once(job_id)


def _get_db() -> Session:
    from ..db import session as db_session
    return db_session.SessionLocal()


def start_scheduler(*, db_factory: Optional[Callable[[], Session]] = None) -> None:
    """Start APScheduler and reload all active persisted schedules."""
    engine = _get_scheduler()
    factory = db_factory or _get_db
    db = factory()
    try:
        active_jobs = (
            db.query(models.ScheduledJob)
            .filter(
                models.ScheduledJob.is_active == True,  # noqa: E712
                models.ScheduledJob.is_deleted != True,  # noqa: E712
            )
            .all()
        )
        for job in active_jobs:
            _schedule(job)
    finally:
        db.close()
    logger.info("Scheduler running (%d active jobs registered)", len(engine.get_jobs()))


def shutdown_scheduler() -> None:
    """Gracefully stop APScheduler on application shutdown."""
    global _scheduler_instance
    with _scheduler_lock:
        engine = _scheduler_instance
        _scheduler_instance = None
    if engine is not None and engine.running:
        engine.shutdown(wait=False)
