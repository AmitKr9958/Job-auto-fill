"""Scheduled job (job alert) schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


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
    error_message: Optional[str] = None
    is_active: bool
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


class ScheduledJobCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    job_type: str = Field(..., description="refresh_saved_jobs | score_boost | cleanup_expired")
    cron_expression: str = Field("0 */6 * * *", description="Cron expression")
    timezone: str = Field("UTC", description="Timezone")
