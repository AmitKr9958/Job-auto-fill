"""Proxy router: routes extension requests to Ollama via backend.

Security note: The extension runs in Chrome with a chrome-extension:// origin.
Browsers block cross-origin fetch to Ollama (http://127.0.0.1:11434) because
Ollama does not emit permissive CORS headers for extension origins.

The backend receives the request, validates the user session, then calls Ollama
server-to-server (no CORS involved). No secrets cross the browser boundary.
"""

from __future__ import annotations

import logging
from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.requests import Request
from sqlalchemy.orm import Session

from ..core import dependency
from ..db import session as db_session
from ..services.ai import ollama_chat

router = APIRouter(prefix="", tags=["AI Proxy"])

logger = logging.getLogger(__name__)


def get_db():
    with db_session.get_db() as db:
        yield db


@router.post("/chat/completions")
async def proxy_chat_completions(
    request: Request,
    db: Session = Depends(get_db),
):
    """Proxy chat completions request from extension to Ollama.

    The extension's browser context cannot reach Ollama directly due to CORS.
    The backend is the trusted middleman: it validates the session, then calls
    Ollama server-to-server.
    """
    try:
        payload = await request.json()
    except Exception as exc:
        logger.warning("AI proxy: bad JSON: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid JSON payload",
        ) from exc

    # Validate the user is authenticated (proxy requires token).
    try:
        current = await dependency.get_current_user(request)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        ) from None

    try:
        result = await ollama_chat(
            messages=payload.get("messages", []),
            model=payload.get("model", "gemma4:12b"),
            max_tokens=payload.get("max_tokens", 1024),
        )
        return result
    except services.AINotAvailableError as exc:
        logger.warning("AI proxy: Ollama unavailable: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI provider temporarily unavailable",
        ) from exc
    except Exception as exc:
        logger.exception("AI proxy: generation failed")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="AI generation failed",
        ) from exc
