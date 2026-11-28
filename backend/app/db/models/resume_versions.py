"""Resume versions (version history + generated drafts)."""

from __future__ import annotations

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text, JSON, func, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship

from ..base import Base


class ResumeVersion(Base):
    """Snapshots of a resume as it is optimised for a specific job."""

    __tablename__ = "resume_versions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    resume_id = Column(Integer, ForeignKey("resumes.id", ondelete="CASCADE"), nullable=False, index=True)
    version_name = Column(String(255), nullable=False, default="v1")
    content = Column(Text, nullable=False)  # full sectioned resume text
    content_json = Column(String(20000), nullable=True)  # structured sections
    generated_from_job_id = Column(Integer, ForeignKey("jobs.id", ondelete="SET NULL"), nullable=True, index=True)
    keyword_coverage = Column(Float, nullable=True)  # 0-1
    created_at = None
    updated_at = None

    resume = relationship("Resume", back_populates="versions")
    source_job = relationship("Job", foreign_keys=[generated_from_job_id])

    __table_args__ = (
        CheckConstraint(resume_id.is_not(None)),
    )

    def __repr__(self) -> str:
        return f"<ResumeVersion id={self.id} resume_id={self.resume_id} version={self.version_name}>"
