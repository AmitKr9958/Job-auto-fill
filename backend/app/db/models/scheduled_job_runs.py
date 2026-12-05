"""Execution history for scheduled background jobs."""

from __future__ import annotations

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, func
from sqlalchemy.orm import relationship

from ..base import Base


class ScheduledJobRun(Base):
    """Tracks each execution attempt, retry count, and outcome of a ScheduledJob."""

    __tablename__ = "scheduled_job_runs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    scheduled_job_id = Column(
        Integer, ForeignKey("scheduled_jobs.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    job_type = Column(String(128), nullable=False)
    status = Column(String(32), nullable=False, default="running")  # running | succeeded | failed
    attempt = Column(Integer, nullable=False, default=1)
    affected_count = Column(Integer, nullable=False, default=0)
    error_message = Column(String(500), nullable=True)
    started_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    completed_at = Column(DateTime(timezone=True), nullable=True)

    scheduled_job = relationship("ScheduledJob", back_populates="runs")
