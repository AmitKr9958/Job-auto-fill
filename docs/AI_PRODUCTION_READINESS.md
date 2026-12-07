# JobPilot Pro — AI Production Readiness

**Default Architecture:** Local-first Ollama (`http://127.0.0.1:11434/v1`) + authenticated Local Ollama Companion Bridge (`http://127.0.0.1:11435`, [companion.py](file:///C:/Users/amitk/jobpilot-pro/backend/app/companion.py)), zero paid default models, explicit opt-in hosted consent (`hosted_consent=true`), zero silent paid fallbacks.

---

## 1. Local AI & Companion Verification
- **Companion Security & Inference ([companion.py](file:///C:/Users/amitk/jobpilot-pro/backend/app/companion.py)):**
  - `/health`: `200 OK` (`ok: true`, `ollama_reachable: true`, `models_count: 6`)
  - Missing Bearer token on `/v1/chat/completions`: `HTTP 401`
  - Untrusted `Origin: https://evil.example`: `HTTP 403`
  - Disallowed model (`gemma4:12b` when excluded from allowlist): `HTTP 400`
  - Authorized `qwen3.5:0.8b` completion: `HTTP 200` (translates `/v1/chat/completions` to Ollama `/api/chat` with `think: false`)
  - Loopback-only SSRF check on `OLLAMA_BASE_URL` and exact origin/Host allowlist.
- **Backend AI Endpoints ([ai_proxy_router.py](file:///C:/Users/amitk/jobpilot-pro/backend/app/api/ai_proxy_router.py), [ai.py](file:///C:/Users/amitk/jobpilot-pro/backend/app/services/ai.py)):**
  - `/api/v1/ai/analyze-job` (`provider: "ollama"`), `/api/v1/ai/skills-gap` (`200 OK` structured keys), `/api/v1/ai/career-assistant`, `/api/v1/cover-letters/{id}/generate` all verified live with Ollama (`qwen3.5:0.8b`).
  - Large valid `6 KB` job-description prompt benchmark (`task-2173`): safely bounded by timeout and fell back gracefully after `120.57s` (`ai_provider: "deterministic"`) without hanging workers or crashing.
  - Oversized `35 KB` JD prompt rejected cleanly (`HTTP 422`, `max_length=25000`).

---

## 2. Hosted Consent, OpenRouter `:free`, & Anti-Fabrication Controls
1. **Server-Side Hosted Consent Gate ([ai_providers.py](file:///C:/Users/amitk/jobpilot-pro/backend/app/services/ai_providers.py)):** Verified HTTP `403` across `/api/v1/cover-letters/{id}/generate`, `/api/v1/screening/{id}/draft-answers`, `/api/v1/resumes/{id}/optimize`, `/api/v1/ai/chat/completions`, `/api/v1/ai/analyze-job`, `/api/v1/ai/skills-gap`, `/api/v1/ai/interview-prep`, `/api/v1/ai/career-assistant`, and `/api/v1/ai/test` whenever targeting a non-loopback provider without `hosted_consent=true`.
2. **Host-Based OpenRouter `:free` Guard:** Verified rejection both when `AI_PROVIDER=openrouter` AND when `AI_PROVIDER=openai` targets `https://openrouter.ai/api/v1` with non-`:free` model IDs.
3. **Extension Local Bridge Pinning ([background.ts](file:///C:/Users/amitk/jobpilot-pro/apps/extension/src/background/background.ts), [ai-router.ts](file:///C:/Users/amitk/jobpilot-pro/apps/extension/src/lib/ai-router.ts), [extension-bridge.ts](file:///C:/Users/amitk/jobpilot-pro/frontend/src/lib/extension-bridge.ts)):**
   - `handleBridgeAIChat` pins `activeProvider: "ollama"`, `allowPaid: false`, `ollamaMode: "local"` unless `hostedConsent: true` is explicitly passed.
   - Blocked `custom` provider (`paid: null`) under `allowPaid: false` (`descriptor.paid !== false`) and checked `openrouter.ai` host in `resolveTarget()`.
4. **Session Sign-Out Consent Cleanup ([auth.tsx](file:///C:/Users/amitk/jobpilot-pro/frontend/src/lib/auth.tsx)):** `signOut()` resets `setHostedAIConsent(false)` so opt-in consent never persists across accounts on shared machines.
5. **Anti-Fabrication Prompts & Neutral Fallbacks ([ai.py](file:///C:/Users/amitk/jobpilot-pro/backend/app/services/ai.py)):**
   - Removed ungrounded `"several"` / `"analytics"` text from `_template_screening_answers` and removed fabricated analytics text from `_template_cover_letter`, labeling unavailable-AI fallbacks clearly with `[Template draft — AI provider unavailable; customize before use]`.

---

## 3. Documented AI Limitations
- **CPU Inference Latency:** Cold loads or long prompts (`6 KB+`) on CPU-only Ollama (`qwen3.5:0.8b` / `qwen2.5:3b`) can exceed `120s`, triggering deterministic fallback (`provider="deterministic"` / `"template"`).
- **Content Logging:** Off by default (`AI_LOG_CONTENT=False`); `prompt_tokens`/`completion_tokens` usage telemetry never logs resume text or prompts unless explicitly overridden.
- **Unconsented System Boundary:** If `AI_PROVIDER=groq` on Render (per `render.yaml`), users in the web UI must opt in via the AI & Settings consent checkbox (`hosted_consent`) unless using the local Companion/Extension Ollama bridge.
