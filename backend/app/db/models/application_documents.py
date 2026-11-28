"""Documents attached to an application (tailored resume, cover letter, evidence)."""

from __future__ import annotations

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text, JSON, func, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship

from ..base import Base


class ApplicationDocument(Base):
    """Files attached to an application (tailored resume, cover letter, selfie
    proof, background checks)."""

    __tablename__ = "application_documents"

    id = Column(Integer, primary_key=True, autoincrement=True)
    application_id = Column(Integer, ForeignKey("applications.id", ondelete="CASCADE"), nullable=False, index=True)
    doc_type = Column(String(128), nullable=False)  # tailored_resume | cover_letter | evidence | permit
    file_path = Column(String(1024), nullable=False)  # encrypted artefact path
    mime_type = Column(String(128), nullable=True)
    file_name = Column(String(512), nullable=False)
    is_primary = Column(Boolean, nullable=False, default=False)
    created_at = None
    updated_at = None

    application = relationship("Application", back_populates="documents")

    def __repr__(self) -> str:
        return f"<ApplicationDocument id={self.id} application_id={self.application_id} type={self.doc_type}>"
