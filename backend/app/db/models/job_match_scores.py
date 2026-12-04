"""Explainable job -> candidate compatibility scores."""

from __future__ import annotations

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text, JSON, func, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship

from ..base import Base
from ..base import TimestampMixin


class JobMatchScore(Base):
    """Explainable 0-100 match breakdown per (user, job) pair."""

    __tablename__ = "job_match_scores"

    id = Column(Integer, primary_key=True, autoincrement=True)
    # A job can be matched independently for every user, so uniqueness is on
    # the (user, job) pair rather than on job_id alone.
    job_id = Column(Integer, ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False, index=True)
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
    education_match = Column(Float, nullable=False, default=0.0)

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

    __table_args__ = (
        UniqueConstraint("user_id", "job_id", name="uq_job_match_scores_user_job"),
    )

    @property
    def match_percent(self) -> float:
        """Alias used by the API contract (0-100)."""
        return round(float(self.match_score or 0.0), 2)

    @property
    def subscores(self) -> dict:
        """Nested explainability block consumed by JobMatchRead."""
        return {
            "skills_match": self.skills_match,
            "experience_match": self.experience_match,
            "responsibilities_match": self.responsibilities_match,
            "designation_match": self.designation_match,
            "industry_match": self.industry_match,
            "location_match": self.location_match,
            "compensation_match": self.compensation_match,
            "career_growth_match": self.career_growth_match,
            "education_match": self.education_match,
            "skills_matched": self.skills_matched,
            "skills_missing": self.skills_missing,
            "missing_optional_skills": self.missing_optional_skills,
            "rationale": self.rationale,
            "recommendation": self.recommendation,
            "weighting_version": self.weighting_version,
        }

    def __repr__(self) -> str:
        return f"<JobMatchScore job_id={self.job_id} user_id={self.user_id} score={self.match_score}>"
