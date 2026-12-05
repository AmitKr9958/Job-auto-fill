"""Applications (submission records)."""

from __future__ import annotations

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text, JSON, func, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship

from ..base import Base
from ..base import TimestampMixin


class Application(Base):
    """A submitted job application (or a human-reviewed draft)."""

    __tablename__ = "applications"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    job_id = Column(Integer, ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False, index=True)
    resume_filename = Column(String(512), nullable=True, index=True)
    application_url = Column(String(2048), nullable=True)  # submission page URL
    confirmation_id = Column(String(255), nullable=True, index=True)
    status = Column(String(64), nullable=False, default="Review Required")  # Review Required | Applied | Pending | Failed | Rejected | Expired
    submission_date = Column(Date, nullable=True)
    reviewed = Column(Boolean, nullable=False, default=False)
    notes = Column(Text, nullable=True)
    reminder_at = Column(DateTime(timezone=True), nullable=True)
    reminder_note = Column(String(500), nullable=True)

    # Relations
    events = relationship("ApplicationEvent", back_populates="application", cascade="all, delete-orphan")
    documents = relationship("ApplicationDocument", back_populates="application", cascade="all, delete-orphan")
    screening_answers = relationship("ScreeningAnswer", back_populates="application", cascade="all, delete-orphan")
    interview_records = relationship("InterviewRecord", back_populates="application", cascade="all, delete-orphan")

    user = relationship("User", back_populates="_applications")
    job = relationship("Job", back_populates="applications")

    __table_args__ = (
        UniqueConstraint(user_id, job_id),
    )

    @property
    def job_title(self) -> str | None:
        return self.job.title if self.job is not None else None

    @property
    def job_company(self) -> str | None:
        return self.job.company_name if self.job is not None else None

    def __repr__(self) -> str:
        return f"<Application id={self.id} user_id={self.user_id} job_id={self.job_id} status={self.status}>"
