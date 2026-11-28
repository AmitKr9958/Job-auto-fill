"""Notification preferences."""

from __future__ import annotations

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text, JSON, func, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship

from ..base import Base


class NotificationPreference(Base):
    """Per-user, per-channel notification setup."""

    __tablename__ = "notification_preferences"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    channel = Column(String(64), nullable=False)  # email | push | sms
    is_enabled = Column(Boolean, nullable=False, default=True)
    frequency = Column(String(64), nullable=False, default="immediate")  # immediate | daily_digest | weekly
    created_at = None
    updated_at = None

    user = relationship("User", back_populates="notification_preferences")

    __table_args__ = (
        UniqueConstraint(user_id, channel),
    )

    def __repr__(self) -> str:
        return f"<NotificationPreference user_id={self.user_id} channel={self.channel}>"
