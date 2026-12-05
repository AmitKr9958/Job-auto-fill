# Free AI Model Benchmark (Local Ollama & Free Hosted Tiers)

**Date:** 2026-12-05  
**Host hardware:** Windows 11, CPU-only inference (12 GB system RAM; `size_vram = 0`)  
**Ollama runtime:** `0.40.20` at `http://127.0.0.1:11434`

---

## 1. Critical Protocol Finding: `/v1/chat/completions` vs `/api/chat` (`think: false`)

During benchmarking on Ollama `0.40.20`, calling `/v1/chat/completions` on `qwen3.5:*` thinking-capable models left extended reasoning active even when `think: false` was passed in the JSON payload. On `qwen3.5:0.8b`, the model spent its entire `max_tokens` budget inside hidden reasoning and returned an empty assistant `content` (`0/3` JSON success, `0`-char cover letter).

Switching local Ollama calls in both [backend/app/companion.py](file:///C:/Users/amitk/jobpilot-pro/backend/app/companion.py) and [apps/extension/src/lib/ai-router.ts](file:///C:/Users/amitk/jobpilot-pro/apps/extension/src/lib/ai-router.ts) to Ollama's native `/api/chat` endpoint with `"think": false` resolved empty-output failures cleanly (`3/3` JSON across all 4 tested models).

---

## 2. Measured Local Ollama Benchmark Results (`/api/chat`, `think: false`)

Each model was unloaded before cold start (`keep_alive: 0`) and tested on the identical 5-prompt suite (`ping` cold + warm, `resume_analysis` JSON, `job_match` JSON, `cover_letter` 3-paragraph generation, and `screening_answer` JSON). Process RAM and CPU seconds were measured across `ollama` / `llama-server` worker processes.

| Model | Peak RAM (MB) | Cold Ping (s) | Warm Ping (s) | Resume JSON (s) | Job Match JSON (s) | Cover Letter (s / chars) | Screening JSON (s) | JSON Valid | Total CPU Time (s) | Quality & Engineering Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| `qwen3.5:0.8b` | `1785.9` | `68.50` | `0.59` | `30.35` | `21.80` | `47.07` (`1322`) | `21.54` | `3/3` | `343.27` | Fastest text latency & lowest RAM; slightly over-eager in cover letter (invented "over 100 users" and claimed "Azure Data Factory" from nice-to-have). Good low-RAM fallback. |
| `qwen3.5:2b` | `2963.1` | `94.03` | `1.19` | `41.27` | `49.94` | `62.90` (`1269`) | `30.10` | `3/3` | `541.03` | Higher RAM (`2.96 GB`) than `qwen2.5:3b`; misclassified `Python` in `missing_skills` during `job_match` and wrote cover letter in third person claiming ADF experience. |
| `qwen2.5:3b` *(Default)* | `2161.0` | `56.91` | `0.63` | `47.15` | `41.34` | `85.68` (`1491`) | `46.46` | `3/3` | `602.58` | **Recommended Default.** Lowest cold-load time (`56.91s`), moderate RAM (`2.16 GB`), first-person structured cover letter, and works reliably on both `/api/chat` and `/v1/chat/completions`. |
| `qwen3.5:4b` | `3982.8` | `271.15` | `1.61` | `84.17` | `87.23` | `127.83` (`1570`) | `47.82` | `3/3` | `830.41` | Highest accuracy (zero ADF hallucination; exact `missing_skills: ["Azure Data Factory"]`), but `3.98 GB` RAM + `271s` cold load causes memory pressure on 12 GB CPU machines. |

### Error-Handling Check
- Requesting `nonexistent-model:0b` from `/api/chat` returned `HTTP 404` (`0.17s`) with structured error `{"error":"model 'nonexistent-model:0b' not found"}`.

### Recommendation
- **Primary Local Model:** `qwen2.5:3b` (best balance of `2.16 GB` RAM, `56.9s` cold load, `0.63s` warm ping, `/v1` + `/api/chat` compatibility, and structured letter quality).
- **Low-Memory Fallback:** `qwen3.5:0.8b` (only via native `/api/chat` with `think: false` or the local Companion bridge).

---

## 3. Free Hosted Provider & Model Catalog Verification (2026-12-05)

Live catalog and documentation audit (no paid keys enabled; hosted fallback remains **disabled / opt-in only**):

| Provider | Free Access Tier | Verified Free Models / Limits | Privacy & Usage Guardrails |
|---|---|---|---|
| **Google Gemini API** | Free tier (`ai.google.dev`) | `gemini-2.5-flash` / `gemini-flash-latest`, `gemini-2.5-flash-lite` (no charge on free tier; RPM/RPD subject to current Google AI Studio quotas) | Prompts leave local machine when enabled; prompts capped & opt-in gated (`ai.usage` logs never store raw resume/prompt content). |
| **OpenRouter** | Free `:free` endpoints (`openrouter.ai/api/v1/models`) | Verified 12 models at `$0/$0` (`prompt=0, completion=0`) including `google/gemma-4-26b-a4b-it:free`, `google/gemma-4-31b-it:free`, `nvidia/nemotron-3.5-lightning:free`, `nvidia/nemotron-3-ultra-550b-a55b:free`, `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free`, `liquid/lfm-3-1.7b:free`. Standard limits: `20 RPM`, `50 RPD` (`1,000 RPD` if account has `>=$10` lifetime credits). | Backend (`ai_providers.py`) and Extension (`ai-router.ts`) **reject any OpenRouter model lacking the `:free` suffix** unless explicitly unlocked; verified via `test_openrouter_requires_free_model_suffix`. |
| **Groq** | Free developer tier (`console.groq.com`) | `openai/gpt-oss-20b`, `llama-3.1-8b-instant` (`30 RPM`, `1,000 RPD`, `8,000 TPM`, `200,000 TPD` documented for free tier) | Server-enforced model allowlist and explicit privacy disclosure before opt-in. |
| **Cerebras** | Promotional trial only (`inference.cerebras.ai`) | Free tier uses promo credit (`$5` / 30 days) often requiring a payment method; **excluded from default free-tier fallbacks** to comply with the zero-cost rule. | Disabled by default. |
