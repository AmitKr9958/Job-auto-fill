"""Interview preparation topics."""

from __future__ import annotations

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text, JSON, func, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship

from ..base import Base


class InterviewPreparation(Base):
    """Prepared talking points, questions & answers for a specific interview."""

    __tablename__ = "interview_preparation"

    id = Column(Integer, primary_key=True, autoincrement=True)
    interview_record_id = Column(Integer, ForeignKey("interview_records.id", ondelete="CASCADE"), nullable=False, index=True)
    topic = Column(String(255), nullable=False)  # "STAR story", "domain X", "technical"
    depth = Column(String(64), nullable=True)  # high | medium | low
    notes = Column(Text, nullable=True)
    created_at = None
    updated_at = None

    interview = relationship("InterviewRecord", back_populates="preparation")

    def __repr__(self) -> str:
        return f"<InterviewPreparation id={self.id} interview_id={self.interview_record_id} topic={self.topic}>"
