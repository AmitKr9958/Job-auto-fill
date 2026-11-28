"""Explainable job -> candidate compatibility scores."""

from __future__ import annotations

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text, JSON, func, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship

from ..base import Base


class JobMatchScore(Base):
    """Explainable 0-100 match breakdown per (user, job) pair."""

    __tablename__ = "job_match_scores"

    id = Column(Integer, primary_key=True, autoincrement=True)
    job_id = Column(Integer, ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)

    # Explainable sub-scores (0-1)
    skills_match = Column(Float, nullable=False, default=0.0)
    experience_match = Column(Float, nullable=False, default=0.0)
    responsibilities_match = Column(Float, nullable=False, default=0.0)
    designation_match = Column(Float, nullable=False, default=0.0)
    industry_match = Column(Float, nullable=False, default=0.0)
    location_match = Column(Float, nullable=False, default=0.0)
    compensation_match = Column(Float, nullable=False, default=0.0)
    career_growth_match = Column(Float, nullable=False, default=0.0)

    # Aggregates + rationale
    match_score = Column(Float, nullable=False, default=0.0)  # 0-100 (computed)
    skills_matched = Column(String(2048), nullable=True)
    skills_missing = Column(String(2048), nullable=True)
    missing_optional_skills = Column(String(2048), nullable=True)
    rationale = Column(Text, nullable=True)
    recommendation = Column(String(64), nullable=True)  # apply | review | skip
    weighting_version = Column(String(64), nullable=False, default="default_v1")

    job = relationship("Job", back_populates="match_scores")
    user = relationship("User", back_populates="match_scores")

    created_at = None
    updated_at = None

    def __repr__(self) -> str:
        return f"<JobMatchScore job_id={self.job_id} user_id={self.user_id} score={self.match_score}>"
