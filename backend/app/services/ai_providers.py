"""Provider registry and safe status reporting for the AI layer.

Only one provider is active at a time; it is selected exclusively by backend
environment variables.  The browser never sends a provider URL or API key.
"""

from __future__ import annotations

from urllib.parse import urlsplit

from ..config import settings

# Metadata is descriptive, not a promise of availability.  Free tiers change;
# the verification date and official documentation are recorded so operators
# can re-check before enabling a hosted provider.
PROVIDERS = [
    {
        "id": "ollama",
        "name": "Ollama (local)",
        "kind": "local",
        "free": True,
        "paid": False,
        "requires_key": False,
        "docs": "https://ollama.com/",
        "privacy": "Prompts stay on this computer.",
    },
    {
        "id": "groq",
        "name": "Groq",
        "kind": "hosted",
        "free": True,
        "paid": False,
        "requires_key": True,
        "docs": "https://console.groq.com/docs/overview",
        "privacy": "Prompts leave this computer and are processed by Groq.",
    },
    {
        "id": "openrouter",
        "name": "OpenRouter (explicitly free models only)",
        "kind": "hosted",
        "free": True,
        "paid": False,
        "requires_key": True,
        "docs": "https://openrouter.ai/collections/free-models/",
        "privacy": "Prompts leave this computer and are processed by the model provider.",
    },
    {
        "id": "gemini",
        "name": "Google Gemini API (free-tier models only)",
        "kind": "hosted",
        "free": True,
        "paid": False,
        "requires_key": True,
        "docs": "https://ai.google.dev/gemini-api/docs/pricing",
        "privacy": "Prompts leave this computer and are processed by Google.",
    },
]


def _endpoint_host() -> str:
    parsed = urlsplit(settings.AI_BASE_URL)
    return (parsed.hostname or "").lower()


def is_loopback_provider() -> bool:
    return _endpoint_host() in {"127.0.0.1", "localhost", "::1"}


def current_status() -> dict:
    provider = (settings.AI_PROVIDER or "ollama").lower()
    meta = next((p for p in PROVIDERS if p["id"] == provider), None)
    if meta is None:
        meta = {
            "id": provider,
            "name": provider,
            "kind": "openai-compatible",
            "free": False,
            "paid": None,
            "requires_key": True,
            "docs": "",
            "privacy": "Unknown provider; review its data policy before use.",
        }
    return {
        **meta,
        "enabled": True,
        "model": settings.AI_MODEL,
        "endpoint_host": _endpoint_host(),
        "api_key_configured": bool((settings.AI_API_KEY or "").strip()),
        "timeout_seconds": settings.AI_TIMEOUT_SECONDS,
        "fallback_mode": settings.AI_FALLBACK_MODE,
        "thinking_enabled": settings.AI_THINKING,
        "privacy_notice": settings.AI_PRIVACY_NOTICE,
        "is_local": is_loopback_provider(),
    }


def registry() -> dict:
    provider = (settings.AI_PROVIDER or "ollama").lower()
    entries = []
    for item in PROVIDERS:
        entries.append(
            {
                **item,
                "enabled": item["id"] == provider,
                "configured": (
                    item["id"] == provider
                    and (
                        not item["requires_key"]
                        or bool((settings.AI_API_KEY or "").strip())
                    )
                ),
            }
        )
    return {
        "active": current_status(),
        "providers": entries,
        "note": (
            "Hosted providers are opt-in through Render/local environment variables. "
            "JobPilot never switches to a paid provider automatically."
        ),
    }
