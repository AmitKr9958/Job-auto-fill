"""Candidate answers to screening questions (for a specific application)."""

from __future__ import annotations

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text, JSON, func, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship

from ..base import Base


class ScreeningAnswer(Base):
    """A candidate's answer to a screening question for an application."""

    __tablename__ = "screening_answers"

    id = Column(Integer, primary_key=True, autoincrement=True)
    application_id = Column(Integer, ForeignKey("applications.id", ondelete="CASCADE"), nullable=False, index=True)
    question_id = Column(Integer, ForeignKey("screening_questions.id", ondelete="CASCADE"), nullable=False, index=True)
    answer_text = Column(Text, nullable=True)
    answer_value_json = Column(String(20000), nullable=True)
    is_optional = Column(Boolean, nullable=False, default=False)
    created_at = None
    updated_at = None

    application = relationship("Application", back_populates="screening_answers")
    question = relationship("ScreeningQuestion", back_populates="screening_answers")

    def __repr__(self) -> str:
        return f"<ScreeningAnswer id={self.id} application_id={self.application_id} question_id={self.question_id}>"
