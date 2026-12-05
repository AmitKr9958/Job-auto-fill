"""Saved jobs (bookmarks per user)."""

from __future__ import annotations

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text, JSON, func, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship

from ..base import Base
from ..base import TimestampMixin


class SavedJob(Base):
    """A job a user chose to save (not necessarily applied to)."""

    __tablename__ = "saved_jobs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    job_id = Column(Integer, ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False, index=True)
    notes = Column(Text, nullable=True)
    saved_at = Column(Date, server_default=func.now(), nullable=True)

    job = relationship("Job", back_populates="saved_jobs")
    user = relationship("User", back_populates="saved_jobs")

    # A job is globally unique, but many users must be able to save the same
    # job independently.  The original schema made job_id globally unique,
    # which leaked one user's bookmark into another user's world.
    __table_args__ = (UniqueConstraint("user_id", "job_id", name="uq_saved_jobs_user_job"),)

    def __repr__(self) -> str:
        return f"<SavedJob id={self.id} user_id={self.user_id} job_id={self.job_id}>"
