"""Work experience entries."""

from __future__ import annotations

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text, JSON, func, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship

from ..base import Base


class WorkExperience(Base):
    """Job history (used for resume generation + experience match scoring)."""

    __tablename__ = "work_experience"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    company = Column(String(255), nullable=False)
    designation = Column(String(255), nullable=False)
    location = Column(String(255), nullable=True)
    start_date = Column(Date, nullable=True)
    end_date = Column(Date, nullable=True)
    current = Column(Boolean, nullable=False, default=False)
    responsibilities = Column(Text, nullable=True)   # free-text bullets
    achievements = Column(Text, nullable=True)       # quantified results
    description = Column(Text, nullable=True)        # optional free-form narrative
    created_at = None
    updated_at = None

    user = relationship("User", back_populates="work_experience")

    __table_args__ = (
        UniqueConstraint(user_id, company, designation, start_date, end_date),
    )

    def __repr__(self) -> str:
        return f"<WorkExperience id={self.id} company={self.company} designation={self.designation} current={self.current}>"
