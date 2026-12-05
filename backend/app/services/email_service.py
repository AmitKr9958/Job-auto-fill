"""Transactional email helper (honest opt-in SMTP delivery).

Never reports unconfigured email functionality as operational.
"""

from __future__ import annotations

import logging
import os
import smtplib
from email.message import EmailMessage

from ..config import settings

logger = logging.getLogger("jobpilot.pro.email")


def is_configured() -> bool:
    host = (os.environ.get("SMTP_HOST") or settings.SMTP_HOST or "").strip()
    sender = (os.environ.get("SMTP_FROM") or settings.SMTP_FROM or "").strip()
    return bool(host and sender)


def send_email(*, to_address: str, subject: str, body: str) -> bool:
    if not is_configured():
        return False
    host = (os.environ.get("SMTP_HOST") or settings.SMTP_HOST or "").strip()
    port = int(os.environ.get("SMTP_PORT") or settings.SMTP_PORT or 587)
    user = (os.environ.get("SMTP_USER") or settings.SMTP_USER or "").strip()
    password = (os.environ.get("SMTP_PASSWORD") or settings.SMTP_PASSWORD or "").strip()
    sender = (os.environ.get("SMTP_FROM") or settings.SMTP_FROM or "").strip()

    msg = EmailMessage()
    msg["From"] = sender
    msg["To"] = to_address
    msg["Subject"] = subject
    msg.set_content(body)

    with smtplib.SMTP(host, port, timeout=15) as server:
        if settings.SMTP_USE_TLS:
            server.starttls()
        if user and password:
            server.login(user, password)
        server.send_message(msg)
    return True
