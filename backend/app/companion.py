"""Local Ollama Companion Bridge for JobPilot Pro.

Runs strictly on 127.0.0.1:11435 so a browser frontend (including a hosted
Vercel deployment) or the Chrome extension can reach the user's local Ollama
without exposing port 11434 publicly or enabling wildcard CORS.

Security invariants:
- Bound strictly to 127.0.0.1 (never 0.0.0.0).
- Exact origin allowlist only (wildcard ``*`` is rejected).
- Chrome Private Network Access (PNA) preflight allowed only for allowlisted origins.
- Bearer token required on ``/v1/chat/completions`` and ``/v1/models``.
- Prompts and resumes are never persisted to disk or written to logs.
"""

from __future__ import annotations

import hmac
import logging
import os
import secrets
from pathlib import Path
from typing import Any, Literal
from urllib.parse import urlsplit

import httpx
import uvicorn
from fastapi import FastAPI, Header, HTTPException, Request, Response, status
from pydantic import BaseModel, ConfigDict, Field

logger = logging.getLogger("jobpilot.companion")

COMPANION_HOST = "127.0.0.1"
COMPANION_PORT = int(os.environ.get("COMPANION_PORT", "11435"))
OLLAMA_BASE = os.environ.get("OLLAMA_BASE_URL", "http://127.0.0.1:11434").rstrip("/")
OLLAMA_TIMEOUT = float(os.environ.get("COMPANION_TIMEOUT_SECONDS", "300"))
ALLOWED_MODELS = {
    m.strip()
    for m in os.environ.get(
        "COMPANION_ALLOWED_MODELS", "qwen2.5:3b,qwen3.5:0.8b,qwen3.5:2b,qwen3.5:4b"
    ).split(",")
    if m.strip()
}

_DEFAULT_ORIGINS = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]


def allowed_origins() -> list[str]:
    raw = os.environ.get("COMPANION_ALLOWED_ORIGINS", "")
    origins = [o.strip().rstrip("/") for o in raw.split(",") if o.strip()] if raw else list(_DEFAULT_ORIGINS)
    if "*" in origins:
        raise RuntimeError("Wildcard '*' is forbidden in COMPANION_ALLOWED_ORIGINS")
    return origins


def _load_or_create_token() -> str:
    env_tok = os.environ.get("COMPANION_TOKEN", "").strip()
    if env_tok:
        return env_tok
    token_path = Path.home() / ".jobpilot-companion-token"
    if token_path.is_file():
        existing = token_path.read_text(encoding="utf-8").strip()
        if len(existing) >= 24:
            return existing
    token = secrets.token_urlsafe(32)
    token_path.write_text(token, encoding="utf-8")
    try:
        os.chmod(token_path, 0o600)
    except OSError:
        pass
    return token


_COMPANION_TOKEN = _load_or_create_token()

# Ensure OLLAMA_BASE stays on loopback so the companion cannot be misused as an SSRF relay.
_parsed_ollama = urlsplit(OLLAMA_BASE)
if (_parsed_ollama.hostname or "").lower() not in {"127.0.0.1", "localhost", "::1"}:
    raise RuntimeError("OLLAMA_BASE_URL for local companion must be a loopback address")


class ChatMsg(BaseModel):
    model_config = ConfigDict(extra="forbid")
    role: Literal["system", "user", "assistant"]
    content: str = Field(min_length=1, max_length=24_000)


class CompanionChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    model: str = Field(default="qwen2.5:3b", min_length=1, max_length=128)
    messages: list[ChatMsg] = Field(min_length=1, max_length=40)
    max_tokens: int = Field(default=1024, ge=1, le=4096)
    temperature: float = Field(default=0.3, ge=0.0, le=2.0, allow_inf_nan=False)
    think: bool = False


app = FastAPI(title="JobPilot Local Ollama Companion", version="1.0.0", docs_url=None, redoc_url=None)


def _origin_allowed(origin: str) -> bool:
    if not origin:
        return False
    norm = origin.rstrip("/")
    if norm in allowed_origins():
        return True
    if norm.startswith("chrome-extension://"):
        allowed_exts = {
            e.strip().lower()
            for e in os.environ.get("COMPANION_ALLOWED_EXTENSIONS", "").split(",")
            if e.strip()
        }
        if not allowed_exts:
            return True
        ext_id = norm[len("chrome-extension://"):].split("/", 1)[0].lower()
        return ext_id in allowed_exts
    return False


def _host_allowed(host_header: str) -> bool:
    if not host_header:
        return True
    host_only = host_header.split(":", 1)[0].strip().lower()
    if host_header.strip().startswith("["):
        host_only = host_header.strip().split("]", 1)[0].lstrip("[").lower()
    return host_only in {"127.0.0.1", "localhost", "::1", "testserver"}


@app.middleware("http")
async def origin_and_pna_middleware(request: Request, call_next):
    host_header = (request.headers.get("host") or "").strip()
    if host_header and not _host_allowed(host_header):
        return Response(status_code=status.HTTP_403_FORBIDDEN, content="Host not allowed")
    origin = (request.headers.get("origin") or "").strip()
    if origin and not _origin_allowed(origin):
        return Response(status_code=status.HTTP_403_FORBIDDEN, content="Origin not allowlisted")

    if request.method == "OPTIONS":
        resp = Response(status_code=status.HTTP_204_NO_CONTENT)
    else:
        resp = await call_next(request)

    if origin and _origin_allowed(origin):
        resp.headers["Access-Control-Allow-Origin"] = origin
        resp.headers["Vary"] = "Origin"
        resp.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
        resp.headers["Access-Control-Allow-Headers"] = "Authorization, Content-Type"
        if request.headers.get("access-control-request-private-network", "").lower() == "true":
            resp.headers["Access-Control-Allow-Private-Network"] = "true"
    resp.headers["Cache-Control"] = "no-store"
    resp.headers["X-Content-Type-Options"] = "nosniff"
    return resp


def _require_companion_auth(authorization: str = Header(default="")) -> None:
    token = authorization.strip()
    if token.lower().startswith("bearer "):
        token = token[7:].strip()
    if not token or not hmac.compare_digest(token, _COMPANION_TOKEN):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing companion token",
            headers={"WWW-Authenticate": "Bearer"},
        )


@app.get("/health")
async def health():
    """Minimal loopback health check (no sensitive data)."""
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            r = await client.get(f"{OLLAMA_BASE}/api/tags")
            r.raise_for_status()
            models = r.json().get("models") or []
        return {"ok": True, "ollama_reachable": True, "models_count": len(models)}
    except Exception:
        return {"ok": False, "ollama_reachable": False, "models_count": 0}


@app.get("/v1/models")
async def list_models(authorization: str = Header(default="", alias="Authorization")):
    _require_companion_auth(authorization)
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.get(f"{OLLAMA_BASE}/api/tags")
            r.raise_for_status()
            raw = r.json().get("models") or []
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Local Ollama unavailable ({type(exc).__name__})",
        ) from None
    installed = sorted(
        {
            str(item.get("name") or item.get("model"))
            for item in raw
            if isinstance(item, dict) and (item.get("name") or item.get("model"))
        }
    )
    allowed = [m for m in installed if m in ALLOWED_MODELS]
    return {"models": allowed, "installed": installed}


@app.post("/v1/chat/completions")
async def chat_completions(payload: CompanionChatRequest, authorization: str = Header(default="")):
    _require_companion_auth(authorization)
    if payload.model not in ALLOWED_MODELS:
        raise HTTPException(status_code=400, detail="Model is not in companion allowlist")
    native_payload: dict[str, Any] = {
        "model": payload.model,
        "messages": [m.model_dump() for m in payload.messages],
        "stream": False,
        "think": payload.think,
        "options": {
            "temperature": payload.temperature,
            "num_predict": payload.max_tokens,
        },
    }
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(OLLAMA_TIMEOUT, connect=10.0)) as client:
            resp = await client.post(f"{OLLAMA_BASE}/api/chat", json=native_payload)
            if resp.status_code == 404:
                raise HTTPException(status_code=404, detail=f"Model '{payload.model}' is not pulled in Ollama")
            resp.raise_for_status()
            data = resp.json()
    except HTTPException:
        raise
    except httpx.TimeoutException:
        raise HTTPException(status_code=504, detail="Local Ollama timed out") from None
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Local Ollama unavailable ({type(exc).__name__})",
        ) from None

    content = ((data.get("message") or {}).get("content") or "").strip()
    return {
        "id": "companion-local",
        "model": payload.model,
        "choices": [{"index": 0, "message": {"role": "assistant", "content": content}, "finish_reason": "stop"}],
        "usage": {
            "prompt_tokens": int(data.get("prompt_eval_count") or 0),
            "completion_tokens": int(data.get("eval_count") or 0),
            "total_tokens": int(data.get("prompt_eval_count") or 0) + int(data.get("eval_count") or 0),
        },
    }


def main() -> None:
    print(f"JobPilot Local Ollama Companion listening on http://{COMPANION_HOST}:{COMPANION_PORT}")
    print("Allowed origins:", ", ".join(allowed_origins()))
    print("Token file:", str(Path.home() / ".jobpilot-companion-token"))
    uvicorn.run(app, host=COMPANION_HOST, port=COMPANION_PORT, log_level="warning")


if __name__ == "__main__":
    main()
