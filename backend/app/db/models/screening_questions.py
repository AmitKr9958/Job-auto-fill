"""Screening questions reported by companies/ATS."""

from __future__ import annotations

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text, JSON, func, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship

from ..base import Base


class ScreeningQuestion(Base):
    """A screening question a company asks (job-specific, persisted)."""

    __tablename__ = "screening_questions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    company_id = Column(Integer, ForeignKey("companies.id", ondelete="SET NULL"), nullable=True, index=True)
    job_id = Column(Integer, ForeignKey("jobs.id", ondelete="SET NULL"), nullable=True, index=True)
    question = Column(String(2048), nullable=False)
    position = Column(String(255), nullable=True)  # e.g. "Application form Q3"
    required = Column(Boolean, nullable=False, default=True)
    placeholder = Column(String(512), nullable=True)
    created_at = None
    updated_at = None

    job = relationship("Job", back_populates="screening_questions")
    screening_answers = relationship("ScreeningAnswer", back_populates="question", cascade="all, delete-orphan")

    def __repr__(self) -> str:
        return f"<ScreeningQuestion id={self.id} question={self.question}>"
