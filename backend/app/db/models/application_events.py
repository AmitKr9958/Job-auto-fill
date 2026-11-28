"""Application lifecycle events (audit trail of each step)."""

from __future__ import annotations

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text, JSON, func, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship

from ..base import Base


class ApplicationEvent(Base):
    """Discrete events in an application's lifecycle (discovered, scored, resumed
    generated, submitted, confirmed, paused, reviewed)."""

    __tablename__ = "application_events"

    id = Column(Integer, primary_key=True, autoincrement=True)
    application_id = Column(Integer, ForeignKey("applications.id", ondelete="CASCADE"), nullable=False, index=True)
    event_type = Column(String(128), nullable=False)  # scored | resume_generated | submitted | confirmed | paged | reviewed | failed
    payload = Column(String(20000), nullable=True)  # JSON
    occurred_at = Column(Date, server_default=func.now(), nullable=True)
    created_at = None
    updated_at = None

    application = relationship("Application", back_populates="events")

    def __repr__(self) -> str:
        return f"<ApplicationEvent id={self.id} application_id={self.application_id} type={self.event_type}>"
