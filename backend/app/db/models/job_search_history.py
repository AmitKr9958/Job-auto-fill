"""Job search (discovery) history per user."""

from __future__ import annotations

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text, JSON, func, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship

from ..base import Base


class JobSearchHistory(Base):
    """Record of each search run (query, filters, results) for analytics."""

    __tablename__ = "job_search_history"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    job_id = Column(Integer, ForeignKey("jobs.id", ondelete="SET NULL"), nullable=True, index=True)
    query = Column(String(1024), nullable=False)
    filters_json = Column(String(20000), nullable=True)  # JSON of the search form
    result_count = Column(Integer, nullable=False, default=0)
    created_at = None
    updated_at = None

    user = relationship("User", back_populates="search_history")
    job = relationship("Job", back_populates="search_history")

    def __repr__(self) -> str:
        return f"<JobSearchHistory id={self.id} user_id={self.user_id} query={self.query}>"
