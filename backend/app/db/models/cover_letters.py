"""Cover letters."""

from __future__ import annotations

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text, JSON, func, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship

from ..base import Base, SoftDeleteMixin


class CoverLetter(Base, SoftDeleteMixin):
    """A generated cover letter tailored to a specific job."""

    __tablename__ = "cover_letters"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    job_id = Column(Integer, ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False, index=True)
    resume_id = Column(Integer, ForeignKey("resumes.id", ondelete="SET NULL"), nullable=True, index=True)
    status = Column(String(64), nullable=False, default="draft")  # draft | ready | sent | rejected
    content = Column(Text, nullable=False)
    version = Column(String(64), nullable=False, default="v1")
    generated_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=True)
    created_at = None
    updated_at = None

    user = relationship("User", back_populates="cover_letters")
    job = relationship("Job", back_populates="cover_letters")
    resume = relationship("Resume", back_populates="cover_letters")

    __table_args__ = (
        UniqueConstraint(user_id, job_id),
    )

    def __repr__(self) -> str:
        return f"<CoverLetter id={self.id} user_id={self.user_id} job_id={self.job_id} status={self.status}>"
