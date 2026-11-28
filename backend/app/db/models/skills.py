"""Technical & soft skills registry."""

from __future__ import annotations

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text, JSON, func, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship

from ..base import Base


class Skill(Base):
    """A single skill with proficiency (0.0=novice .. 5.0=expert)."""

    __tablename__ = "skills"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(255), nullable=False)
    category = Column(String(128), nullable=True)  # e.g. "Power BI", "SQL"
    proficiency = Column(Float, nullable=False, default=3.0)  # 0-5
    is_core = Column(Boolean, nullable=False, default=True)
    created_at = None
    updated_at = None

    user = relationship("User", back_populates="skills")

    __table_args__ = (
        UniqueConstraint(user_id, name),
    )

    def __repr__(self) -> str:
        return f"<Skill id={self.id} user_id={self.user_id} name={self.name} prof={self.proficiency}>"
