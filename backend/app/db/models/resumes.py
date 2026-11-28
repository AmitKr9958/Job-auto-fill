"""Resume documents (master + multiple versions)."""

from __future__ import annotations

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text, JSON, func, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship

from ..base import Base, SoftDeleteMixin


class Resume(Base, SoftDeleteMixin):
    """A resume upload or generated export."""

    __tablename__ = "resumes"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(255), nullable=False, default="Untitled Resume")
    file_path = Column(String(1024), nullable=False)  # encrypted artefact on disk
    file_type = Column(String(32), nullable=False)  # pdf | docx | txt
    mime_type = Column(String(128), nullable=True)
    status = Column(String(64), nullable=False, default="ready")  # ready | processing | error
    word_count = Column(Integer, nullable=True)
    keyword_coverage = Column(Float, nullable=True)  # 0-1 against a job
    is_master = Column(Boolean, nullable=False, default=True)
    export_path = Column(String(1024), nullable=True)  # generated counterpart path
    created_at = None
    updated_at = None

    user = relationship("User", back_populates="resumes")
    cover_letters = relationship("CoverLetter", back_populates="resume", cascade="all, delete-orphan")
    versions = relationship("ResumeVersion", back_populates="resume", cascade="all, delete-orphan")
    sections = relationship("ResumeSection", back_populates="resume", cascade="all, delete-orphan")

    __table_args__ = (
        CheckConstraint(file_type.in_(['pdf','docx','txt'])),
    )

    def __repr__(self) -> str:
        return f"<Resume id={self.id} user_id={self.user_id} is_master={self.is_master} status={self.status}>"
