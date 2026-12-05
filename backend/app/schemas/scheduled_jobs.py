"""Scheduled job (job alert) schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from apscheduler.triggers.cron import CronTrigger
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

AllowedScheduledJobType = Literal[
    "refresh_saved_jobs",
    "score_boost",
    "cleanup_expired",
    "send_job_alerts",
]


class ScheduledJobRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    job_type: str
    cron_expression: str
    timezone: str
    status: str
    next_run_at: Optional[datetime] = None
    last_run_at: Optional[datetime] = None
    run_count: int = 0
    failure_count: int = 0
    error_message: Optional[str] = None
    is_active: bool
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


class ScheduledJobRunRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    scheduled_job_id: int
    user_id: int
    job_type: str
    status: str
    attempt: int
    affected_count: int
    error_message: Optional[str] = None
    started_at: datetime
    completed_at: Optional[datetime] = None


class ScheduledJobCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    job_type: AllowedScheduledJobType
    cron_expression: str = Field("0 */6 * * *", min_length=9, max_length=128)
    timezone: str = Field("UTC", min_length=1, max_length=64)

    @field_validator("timezone")
    @classmethod
    def check_timezone(cls, value: str) -> str:
        tz = value.strip()
        try:
            ZoneInfo(tz)
        except (ZoneInfoNotFoundError, KeyError, ValueError) as exc:
            raise ValueError(f"Unknown timezone: {tz!r}") from exc
        return tz

    @model_validator(mode="after")
    def check_cron_expression(self) -> "ScheduledJobCreate":
        try:
            CronTrigger.from_crontab(self.cron_expression.strip(), timezone=ZoneInfo(self.timezone))
        except Exception as exc:
            raise ValueError(f"Invalid cron expression: {self.cron_expression!r}") from exc
        self.cron_expression = self.cron_expression.strip()
        return self
