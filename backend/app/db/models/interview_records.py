"""Interview records."""

from __future__ import annotations

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text, JSON, func, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship

from ..base import Base


class InterviewRecord(Base):
    """An interview the candidate attended / is attending."""

    __tablename__ = "interview_records"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    application_id = Column(Integer, ForeignKey("applications.id", ondelete="SET NULL"), nullable=True, index=True)
    job_id = Column(Integer, ForeignKey("jobs.id", ondelete="SET NULL"), nullable=True, index=True)
    stage = Column(String(128), nullable=False)  # phone | technical | panel | final
    status = Column(String(64), nullable=False, default="upcoming")  # upcoming | completed | passed | failed | declined
    scheduled_date = Column(Date, nullable=True)
    interview_date = Column(Date, nullable=True)
    interviewer = Column(String(255), nullable=True)
    notes = Column(Text, nullable=True)
    created_at = None
    updated_at = None

    user = relationship("User", back_populates="interview_records")
    application = relationship("Application", back_populates="interview_records")
    job = relationship("Job", back_populates="interview_records")
    preparation = relationship("InterviewPreparation", back_populates="interview", cascade="all, delete-orphan")

    def __repr__(self) -> str:
        return f"<InterviewRecord id={self.id} application_id={self.application_id} stage={self.stage} status={self.status}>"
