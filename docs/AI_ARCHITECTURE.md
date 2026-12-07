# JobPilot Pro — AI & Privacy Architecture

**Design Principle:** Privacy-first local inference by default, deterministic fallback everywhere, zero silent paid cloud calls, and strict anti-fabrication grounding.

---

## 1. Inference Routing Tiers

```
User Trigger (UI Copilot / Cover Letter / Screening Q&A / Resume Tailor / Interview Prep)
  │
  ├── Option A (Browser -> Local Ollama Companion `127.0.0.1:11435`)
  │     • Strict loopback + Bearer token + CORS origin allowlist + PNA header
  │     • Proxies directly to user's Ollama (`127.0.0.1:11434/v1`)
  │     • Resumes & prompts never leave localhost or hit disk/logs
  │
  ├── Option B (Backend AI Proxy `/api/v1/ai/*` -> `AI_PROVIDER`)
  │     1. `ollama` (Default): `http://127.0.0.1:11434/v1` (models: `qwen2.5:3b`, `qwen3.5:0.8b`, `qwen3.5:2b`, `qwen3.5:4b`)
  │     2. Hosted Opt-In (`hosted_consent=true` explicitly required per request):
  │        • OpenRouter (`:free` model suffix enforced server-side in `ai_providers.py`)
  │        • Groq / Google Gemini free tier (operator-configured key; never exposed to client)
  │     3. Declined Hosted Consent (`hosted_consent=false` on non-loopback provider):
  │        • Router boundary (`enforce_hosted_consent`) raises HTTP 403 Forbidden immediately
  │     4. AI Provider Offline / `AIUnavailableError`:
  │        • Returns deterministic structured `template` scaffold (`provider: "template"`) without auto-upgrading to paid endpoints
```

---

## 2. Deterministic vs. Generative Split

| Task | Primary Engine | Fallback / Guardrail |
|---|---|---|
| **Job Match Scoring (`match.py`)** | Pure deterministic 9-factor scorer (0–100 scale) | Missing location/experience/industry/compensation/education default neutral (`0.5`); empty JD responsibilities or blank skills on both sides score `0.25`; optional user-weighted preferences |
| **ATS Keyword & Section Gap Check** | Exact phrase extractor + skill normalizer | Surface matched & missing qualifications verbatim from JD |
| **Cover Letters, Screening & Tailor (`ai.py`)** | Local Ollama / opted-in free model with system grounding rules | Prompt instructs: use ONLY supplied candidate facts; `"provider": "template"` honest scaffold when AI is offline |
| **Interview Prep & Orion Copilot** | Companion Bridge first -> Backend `/api/v1/ai/*` | Structured question bank + STAR prompts when offline |
| **Application Submission** | Human user click only | AI never clicks final submit or invents candidate claims |

---

## 3. Telemetry & Anti-Leakage Controls
- `ai_usage_logs` records `usage_type`, `provider`, `model`, `prompt_tokens`, `completion_tokens`, `latency_seconds`, and `cost_usd` (`0.0` for local/free).
- `AI_LOG_CONTENT` defaults to `False` (`config.py`), so raw resume text and prompts are excluded from `AIUsageLog.input_text`/`output_text` unless an operator explicitly opts in.
- Thinking-mode suppression (`think: false` / reasoning budget limits on Qwen 3.5 / small models) prevents empty content responses under short token budgets.
