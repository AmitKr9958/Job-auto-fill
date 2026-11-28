"""Education entries."""

from __future__ import annotations

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text, JSON, func, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship

from ..base import Base


class Education(Base):
    """Academic records for resume generation & filtering."""

    __tablename__ = "education"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    school = Column(String(255), nullable=False)
    degree = Column(String(128), nullable=False)
    field_of_study = Column(String(255), nullable=True)
    start_date = Column(Date, nullable=True)
    end_date = Column(Date, nullable=True)
    gpa = Column(Float, nullable=True)
    description = Column(Text, nullable=True)
    is_ged_or_hsd = Column(Boolean, nullable=False, default=False)
    created_at = None
    updated_at = None

    user = relationship("User", back_populates="education")

    __table_args__ = (
        UniqueConstraint(user_id, school, degree, start_date, end_date),
    )

    def __repr__(self) -> str:
        return f"<Education id={self.id} school={self.school} degree={self.degree}>"
