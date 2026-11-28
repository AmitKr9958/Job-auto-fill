"""Resume sections (structured, editable per job-optimised resume)."""

from __future__ import annotations

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text, JSON, func, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship

from ..base import Base


class ResumeSection(Base):
    """A named section within a resume (summary, skills, experience, education...)."""

    __tablename__ = "resume_sections"

    id = Column(Integer, primary_key=True, autoincrement=True)
    resume_id = Column(Integer, ForeignKey("resumes.id", ondelete="CASCADE"), nullable=False, index=True)
    section_type = Column(String(64), nullable=False)  # summary | skills | experience | education | certifications | projects | awards
    title = Column(String(255), nullable=True)
    content = Column(Text, nullable=False)
    order_index = Column(Integer, nullable=False, default=0)
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = None
    updated_at = None

    resume = relationship("Resume", back_populates="sections")

    __table_args__ = (
        UniqueConstraint(resume_id, section_type),
    )

    def __repr__(self) -> str:
        return f"<ResumeSection id={self.id} resume_id={self.resume_id} type={self.section_type}>"
