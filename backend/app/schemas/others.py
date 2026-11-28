"""Screening, interview, automation, notification, subscription, integration, audit, ai-usage, search-history schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field

from .base import BaseResponse


# --------------------------------------------------------------------------- #
# Screening
# --------------------------------------------------------------------------- #
class ScreeningQuestionRead(BaseModel):
    id: int
    company_id: Optional[int] = None
    job_id: Optional[int] = None
    question: str
    position: Optional[str] = None
    required: bool = True
    placeholder: Optional[str] = None
    created_at: datetime

    class Config:
        from ..db.models.screening_questions import ScreeningQuestion

        from_attributes = True


class ScreeningAnswerCreate(BaseModel):
    application_id: int
    question_id: int
    answer_text: Optional[str] = None


class ScreeningAnswerRead(BaseModel):
    id: int
    application_id: int
    question_id: int
    answer_text: Optional[str] = None
    is_optional: bool = False
    created_at: datetime

    class Config:
        from ..db.models.screening_answers import ScreeningAnswer

        from_attributes = True# --------------------------------------------------------------------------- #
# Interview
# --------------------------------------------------------------------------- #
class InterviewRecordCreate(BaseModel):
    stage: str
    status: str = "upcoming"
    scheduled_date: Optional[str] = None
    interview_date: Optional[str] = None
    interviewer: Optional[str] = None
    notes: Optional[str] = None


class InterviewRecordRead(BaseModel):
    id: int
    user_id: int
    application_id: Optional[int] = None
    job_id: Optional[int] = None
    stage: str
    status: str = "upcoming"
    scheduled_date: Optional[str] = None
    interview_date: Optional[str] = None
    interviewer: Optional[str] = None
    notes: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from ..db.models.interview_records import InterviewRecord

        from_attributes = True


# --------------------------------------------------------------------------- #
# Automation
# --------------------------------------------------------------------------- #
class AutomationTaskCreate(BaseModel):
    task_type: str
    payload_json: Optional[str] = None


class AutomationTaskRead(BaseModel):
    id: int
    user_id: int
    task_type: str
    status: str = "queued"
    payload_json: Optional[str] = None
    started_at: Optional[str] = None
    completed_at: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from ..db.models.automation_tasks import AutomationTask

        from_attributes = True


class AutomationLogRead(BaseModel):
    id: int
    task_id: int
    level: str
    message: str
    payload_json: Optional[str] = None
    created_at: datetime

    class Config:
        from ..db.models.automation_logs import AutomationLog

        from_attributes = True


# --------------------------------------------------------------------------- #
# Notification / Subscription / Integration / Audit / AI usage / Search history
# --------------------------------------------------------------------------- #
class NotificationRead(BaseModel):
    id: int
    user_id: int
    channel: str
    title: str
    body: Optional[str] = None
    severity: str = "info"
    is_read: bool = False
    is_dismissed: bool = False
    created_at: datetime
    updated_at: datetime

    class Config:
        from ..db.models.notifications import Notification

        from_attributes = True


class NotificationPreferenceRead(BaseModel):
    id: int
    user_id: int
    channel: str
    is_enabled: bool = True
    frequency: str = "immediate"
    created_at: datetime
    updated_at: datetime

    class Config:
        from ..db.models.notification_preferences import NotificationPreference

        from_attributes = True


class SubscriptionRead(BaseModel):
    id: int
    user_id: int
    plan: str
    status: str = "active"
    current_period_end: Optional[str] = None
    off_count: int = 0
    seat_count: int = 1
    is_active: bool = True
    created_at: datetime
    updated_at: datetime

    class Config:
        from ..db.models.subscriptions import Subscription

        from_attributes = True


class UserIntegrationRead(BaseModel):
    id: int
    user_id: int
    platform: str
    is_active: bool = True
    access_token: Optional[str] = None
    refresh_token: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from ..db.models.user_integrations import UserIntegration

        from_attributes = True


class AIUsageRead(BaseModel):
    id: int
    user_id: int
    usage_type: str
    provider: str
    model: Optional[str] = None
    prompt_tokens: int = 0
    completion_tokens: int = 0
    total_tokens: int = 0
    latency_seconds: Optional[float] = None
    cost_usd: Optional[float] = None
    created_at: datetime

    class Config:
        from ..db.models.ai_usage_logs import AIUsageLog

        from_attributes = True


class ResumeOptimizeIn(BaseModel):
    """Request to generate an AI-optimized job-specific resume."""

    master_sections: Dict[str, Any] = Field(default_factory=dict)
    job_title: str = Field(min_length=1)
    job_description: str = Field(min_length=1)
    company_summary: Optional[str] = None
    profile: Dict[str, Any] = Field(default_factory=dict)


class ResumeOptimizeOut(BaseModel):
    """AI-optimized resume output."""

    optimized_sections: Dict[str, Any] = Field(default_factory=dict)
    revision_notes: str = ""
    matched_skills: List[str] = Field(default_factory=list)
    missing_skills: List[str] = Field(default_factory=list)
    provider: str = "ollama"
    model: Optional[str] = None
    prompt_tokens: int = 0
    completion_tokens: int = 0
    latency_seconds: float = 0.0


class CoverLetterGenerateIn(BaseModel):
    """Request to draft a cover letter."""

    job_title: str = Field(min_length=1)
    job_description: str = Field(min_length=1)
    company_summary: Optional[str] = None
    profile: Dict[str, Any] = Field(default_factory=dict)


class ScreeningAnswersGenerateIn(BaseModel):
    """Request to draft screening-question answers."""

    job_title: str = Field(min_length=1)
    job_description: str = Field(min_length=1)
    profile: Dict[str, Any] = Field(default_factory=dict)
    questions: List[str] = Field(default_factory=list)


class JobSearchHistoryRead(BaseModel):
    id: int
    user_id: int
    query: str
    filters_json: Optional[str] = None
    result_count: int = 0
    created_at: datetime
    updated_at: datetime

    class Config:
        from ..db.models.job_search_history import JobSearchHistory

        from_attributes = True


# Audit log (referenced by admin endpoints)
class SubscriptionCreate(BaseModel):
    plan: str = "freelance"
    status: str = "active"
    current_period_end: Optional[str] = None


class SubscriptionUpdate(BaseModel):
    plan: Optional[str] = None
    status: Optional[str] = None
    current_period_end: Optional[str] = None


class UserIntegrationCreate(BaseModel):
    access_token: Optional[str] = None
    refresh_token: Optional[str] = None
    expires_at: Optional[str] = None
    is_active: bool = True


class NotificationPreferenceCreate(BaseModel):
    channel: str
    is_enabled: bool = True
    frequency: str = "immediate"


class NotificationPreferenceUpdate(BaseModel):
    is_enabled: Optional[bool] = None
    frequency: Optional[str] = None


class JobSearchHistoryCreate(BaseModel):
    query: str
    filters_json: Optional[str] = None
    result_count: int = 0


class AuditLogRead(BaseModel):
    id: int
    user_id: Optional[int] = None
    action: str
    entity_type: str
    entity_id: int
    ip_address: Optional[str] = None
    created_at: datetime

    class Config:
        from ..db.models.audit_logs import AuditLog

        from_attributes = True


