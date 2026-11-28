"""Saved jobs (bookmarks per user)."""

from __future__ import annotations

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text, JSON, func, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship

from ..base import Base


class SavedJob(Base):
    """A job a user chose to save (not necessarily applied to)."""

    __tablename__ = "saved_jobs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    job_id = Column(Integer, ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    notes = Column(Text, nullable=True)
    saved_at = Column(Date, server_default=func.now(), nullable=True)
    created_at = None
    updated_at = None

    job = relationship("Job", back_populates="saved_jobs")
    user = relationship("User", back_populates="saved_jobs")

    def __repr__(self) -> str:
        return f"<SavedJob id={self.id} user_id={self.user_id} job_id={self.job_id}>"
