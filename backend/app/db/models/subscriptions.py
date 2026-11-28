"""Subscriptions & usage tiers."""

from __future__ import annotations

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text, JSON, func, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship

from ..base import Base


class Subscription(Base):
    """SaaS-tier subscription per user."""

    __tablename__ = "subscriptions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    plan = Column(String(64), nullable=False)  # freelance | professional | enterprise
    status = Column(String(32), nullable=False, default="active")  # active | past_due | cancelled | paused
    current_period_end = Column(Date, nullable=True)
    off_count = Column(Integer, nullable=False, default=0)
    seat_count = Column(Integer, nullable=False, default=1)
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = None
    updated_at = None

    user = relationship("User", back_populates="subscriptions")

    def __repr__(self) -> str:
        return f"<Subscription user_id={self.user_id} plan={self.plan}>"
