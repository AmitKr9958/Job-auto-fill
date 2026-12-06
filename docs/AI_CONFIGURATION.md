# AI Configuration Architecture

JobPilot Pro follows a **local-first, zero-cost-default** AI strategy across the FastAPI backend, Next.js frontend, and Chrome MV3 extension.

See also:
- [AI_PROVIDER_CONFIGURATION.md](file:///C:/Users/amitk/jobpilot-pro/docs/AI_PROVIDER_CONFIGURATION.md) — backend environment variables (`AI_PROVIDER`, `AI_BASE_URL`, `AI_MODEL`, `AI_TIMEOUT_SECONDS`, `AI_THINKING`, `AI_FALLBACK_MODE`)
- [LOCAL_OLLAMA_SETUP.md](file:///C:/Users/amitk/jobpilot-pro/docs/LOCAL_OLLAMA_SETUP.md) — Ollama installation, Companion bridge (`127.0.0.1:11435`), and model warmup
- [FREE_AI_MODEL_BENCHMARK.md](file:///C:/Users/amitk/jobpilot-pro/docs/FREE_AI_MODEL_BENCHMARK.md) — empirical CPU/RAM/JSON benchmarks across `qwen3.5:0.8b`, `qwen3.5:2b`, `qwen2.5:3b`, and `qwen3.5:4b`

---

## 1. Local Inference Modes (No Cloud Data Egress)

1. **Backend Direct to Ollama (`127.0.0.1:11434/v1` or `host.docker.internal`)**:
   - Used when the FastAPI backend runs locally on the same machine as Ollama.
   - Default model: `qwen2.5:3b`. Timeout: `180s`–`300s` on CPU hosts.
2. **Local Ollama Companion Bridge (`backend/app/companion.py` on `127.0.0.1:11435`)**:
   - Allows the **Next.js frontend** (even when hosted on Vercel) and **Chrome extension** to use the user's local Ollama without exposing port `11434` to arbitrary origins.
   - Security controls implemented and verified:
     - Binds exclusively to `127.0.0.1:11435`.
     - Exact origin allowlist (`http://localhost:3000`, `http://127.0.0.1:3000`, `chrome-extension://*`, configured Vercel origin). Rejects untrusted origins (`HTTP 403`).
     - Supports Chrome Private Network Access (`Access-Control-Request-Private-Network: true` -> `Access-Control-Allow-Private-Network: true` on `204` preflight).
     - Requires Bearer token loaded from `~/.jobpilot-companion-token` (or `COMPANION_TOKEN`).
     - Translates OpenAI-format `/v1/chat/completions` requests to Ollama native `/api/chat` with `think: false` so `qwen3.5:*` models never emit empty content.
     - Sets `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`; logs no prompts or resumes.
3. **Chrome Extension Service Worker Bridge (`JOBPILOT_EXTENSION_BRIDGE`)**:
   - Content script + `frontend/src/lib/extension-bridge.ts` relay local inference requests through the installed Chrome extension when running without a separate terminal companion.

---

## 2. Hosted Free-Tier Providers (Opt-In Only)

- Hosted providers (Gemini API free tier, OpenRouter `:free` models, Groq free tier) are **never active unless explicitly configured** in backend environment variables (Render) or enabled by explicit user opt-in (`hosted_consent=true` on backend AI endpoints `/api/v1/resumes/{id}/optimize`, `/api/v1/cover-letters/{id}/generate`, `/api/v1/screening/{id}/draft-answers`, and `/api/v1/ai/chat/completions`, plus `allowPaid: false` enforced in the Chrome extension). Calling a hosted backend provider without `hosted_consent=true` returns HTTP `403`.
- **Strict Free-Model Guard:** OpenRouter destinations in `backend/app/services/ai_providers.py` and `apps/extension/src/lib/ai-router.ts` reject any OpenRouter model ID that does not end with `:free`.
- **No Silent Mock/Paid Fallback:** If no live provider is reachable, endpoints honestly report degraded/unavailable (`503` on `/api/v1/ai/test`) or label deterministic fallbacks cleanly (`[Template draft — AI provider unavailable; customize before use]` / `provider="template"` with zero fabricated metrics or claims).

---

## 3. Usage Tracking & Privacy

- Usage logs (`ai_usage_logs`) track model, provider, token counts, latency, and outcome timestamps (`usage_today` filtered strictly from midnight UTC), never storing raw resume text or prompt payloads.
- Cross-provider proxy endpoint (`/api/v1/ai/chat/completions`) verifies authenticated user identity and destination allowlist before forwarding.
