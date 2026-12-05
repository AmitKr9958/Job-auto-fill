"""Scheduled jobs (job alerts, refresh, cleanup) ORM model."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, func, Index
from sqlalchemy.orm import relationship

from ..base import Base
from ..base import TimestampMixin


class ScheduledJob(Base, TimestampMixin):
    """A user's scheduled recurring job (refresh saved jobs, score boost, cleanup)."""

    __tablename__ = "scheduled_jobs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    job_type = Column(String(128), nullable=False)  # refresh_saved_jobs | score_boost | cleanup_expired
    cron_expression = Column(String(128), nullable=False, default="0 */6 * * *")
    timezone = Column(String(64), nullable=False, default="UTC")
    status = Column(String(32), nullable=False, default="queued")  # queued | running | succeeded | failed
    next_run_at = Column(DateTime, nullable=True)
    error_message = Column(String(500), nullable=True)
    last_run_at = Column(DateTime, nullable=True)
    run_count = Column(Integer, nullable=False, default=0)
    failure_count = Column(Integer, nullable=False, default=0)
    is_active = Column(Boolean, nullable=False, default=True)

    user = relationship("User", back_populates="scheduled_jobs", foreign_keys=[user_id])
    runs = relationship("ScheduledJobRun", back_populates="scheduled_job", cascade="all, delete-orphan")

    __table_args__ = (
        Index("ix_scheduled_jobs_user_type", "user_id", "job_type"),
    )
