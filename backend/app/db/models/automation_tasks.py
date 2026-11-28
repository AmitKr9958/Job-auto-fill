"""Automation task queue entries."""

from __future__ import annotations

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text, JSON, func, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship

from ..base import Base


class AutomationTask(Base):
    """Scheduled / queued automation runs (e.g., daily apply sweep, resume scheduler)."""

    __tablename__ = "automation_tasks"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    task_type = Column(String(128), nullable=False)  # refresh_resume | daily_apply_sweep | score_jobs | cleanup_expired
    status = Column(String(64), nullable=False, default="queued")  # queued | running | succeeded | failed | paused
    payload_json = Column(String(40000), nullable=True)  # JSON config passed to the worker
    started_at = Column(Date, nullable=True)
    completed_at = Column(Date, nullable=True)
    created_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    created_at = None
    updated_at = None

    user = relationship("User", back_populates="user_tasks", foreign_keys=[user_id])
    creator = relationship("User", foreign_keys=[created_by])
    logs = relationship("AutomationLog", back_populates="task", cascade="all, delete-orphan")

    def __repr__(self) -> str:
        return f"<AutomationTask id={self.id} user_id={self.user_id} type={self.task_type} status={self.status}>"
