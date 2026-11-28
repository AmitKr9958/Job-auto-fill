"""Candidate professional profile (single source of truth for autofill & resumes)."""

from __future__ import annotations

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text, JSON, func, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship

from ..base import Base, SoftDeleteMixin


class UserProfile(Base, SoftDeleteMixin):
    """Extracted + manually-entered professional profile. Master profile per user."""

    __tablename__ = "user_profiles"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    full_name = Column(String(255), nullable=False)
    email = Column(String(320), nullable=True)
    phone = Column(String(40), nullable=True)
    location = Column(String(255), nullable=True)  # e.g. "Delhi, Delhi NCR"
    linkedin_url = Column(String(1024), nullable=True)
    portfolio_url = Column(String(1024), nullable=True)
    headline = Column(String(255), nullable=True)  # current designation summary
    total_experience_years = Column(Integer, nullable=True)
    relevant_experience_years = Column(Integer, nullable=True)
    timezone = Column(String(64), nullable=True)
    bio_summary = Column(Text, nullable=True)
    avatar_url = Column(String(1024), nullable=True)
    created_at = None
    updated_at = None

    user = relationship("User", back_populates="profiles")

    def __repr__(self) -> str:
        return f"<UserProfile id={self.id} user_id={self.user_id} name={self.full_name}>"
