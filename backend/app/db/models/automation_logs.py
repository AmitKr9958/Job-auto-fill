"""Automation run logs."""

from __future__ import annotations

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text, JSON, func, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship

from ..base import Base


class AutomationLog(Base):
    """Structured logs for an automation run (JSON payloads at each step)."""

    __tablename__ = "automation_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    task_id = Column(Integer, ForeignKey("automation_tasks.id", ondelete="CASCADE"), nullable=False, index=True)
    level = Column(String(32), nullable=False)  # info | warning | error | critical
    message = Column(Text, nullable=False)
    payload_json = Column(String(40000), nullable=True)  # machine-readable event
    created_at = None
    updated_at = None

    task = relationship("AutomationTask", back_populates="logs")

    def __repr__(self) -> str:
        return f"<AutomationLog id={self.id} task_id={self.task_id} level={self.level}>"
