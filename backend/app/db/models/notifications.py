"""Notifications (in-app + email)."""

from __future__ import annotations

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text, JSON, func, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship

from ..base import Base, SoftDeleteMixin


class Notification(Base, SoftDeleteMixin):
    """A push/email notification to a user."""

    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    channel = Column(String(64), nullable=False)  # email | in_app
    title = Column(String(255), nullable=False)
    body = Column(Text, nullable=True)
    severity = Column(String(32), nullable=False, default="info")  # info | success | warning | error
    is_read = Column(Boolean, nullable=False, default=False)
    is_dismissed = Column(Boolean, nullable=False, default=False)
    created_at = None
    updated_at = None

    user = relationship("User", back_populates="notifications")

    def __repr__(self) -> str:
        return f"<Notification id={self.id} user_id={self.user_id} title={self.title}>"
