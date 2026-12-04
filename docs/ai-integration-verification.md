# AI integration — defect, fix and live verification

**Date:** 2026-12-04
**Scope:** `backend/app/services/ai.py`, `ai_match.py`, AI routers, `config.py`

## Defect (why every AI feature silently returned template text)

The AI client had a broken contract and broken call sites:

1. `_chat()` returned the **raw provider JSON body** (a `dict`), while
   `optimize_resume`, `generate_cover_letter`, `generate_screening_answers`,
   `explain_match` and `ai_match._call_ai` all treated that value as **text**
   (`result.strip()`, `json.loads(result)`, `result.split()`). Each path raised,
   and the broad `except` fell back to the deterministic template — so no model
   output could ever reach a caller.
2. `ai_match._call_ai` called the **async** `chat()` from synchronous code
   (returning a coroutine, never awaited).
3. The resume / cover-letter / screening **routers were sync `def`** but called
   async service functions without `await`, so the handlers received a coroutine
   object and raised (502) instead of generating anything.
4. `optimize_resume`'s fallback constructed `ResumeOptimizeOut` with the wrong
   keyword (`revision_note=`), and passed a typed model where a dict was expected.
5. Reasoning ("thinking") models could consume the whole token budget and return
   empty content; there was no control for it and no model discovery.

Net effect: the previous "AI unavailable" finding was **not** a model-speed
problem. No model, fast or slow, could have produced visible output.

## Fix

- Explicit contract: `_chat()` → dict; `chat()` (async) → text; `chat_sync()` →
  text for synchronous callers; `ollama_chat()` → raw dict for the proxy.
- All high-level functions now extract text once (`_extract_content`) and parse
  JSON/markdown sections robustly; template fallback is typed correctly and only
  triggers on `AIUnavailableError`.
- Routers converted to `async def` and now `await` the AI service.
- `ai_match` uses `chat_sync`, so it is valid from sync code.
- Added `AI_THINKING` (default `false`) → sends `think:false` to Ollama only;
  `AI_REASONING_AS_CONTENT` (default `false`) to opt into reasoning-only replies.
- Added `list_models()` / `health()` for model discovery.
- Added `AI_LOG_CONTENT` gate so prompts/resumes are not persisted by default;
  `AI_API_KEY` is used only as a server-side bearer header.
- Default model is `qwen2.5:3b` (installed locally, non-thinking).

## Verification (executed, not claimed)

| Check | Result |
|---|---|
| Warm latency, `qwen2.5:3b`, 20-token reply | 1.0–1.5 s |
| `think:false` accepted by the OpenAI-compatible endpoint | HTTP 200 |
| Contract tests (`test_ai_contract.py`, mocked provider) | **19 passed** |
| Live provider health | `model_available: true`, models: `gemma4:12b`, `nemotron-3-ultra:cloud`, `qwen2.5:3b`, `qwen3.5:4b` |
| Live chat through the app client | HTTP 200 → `PONG` (59 s incl. cold reload) |
| Live cover letter through the app client | 1,614 chars generated in 109.5 s |
| Live suite | **3 passed** (`RUN_AI_LIVE=1`) |

Cold-model latency on this CPU-only host is tens of seconds; warm requests are
1–2 s. The app timeout is 300 s (`AI_TIMEOUT_SECONDS`), so cold starts no longer
fail the request.

## Residual limitations

- CPU-only inference is slow for long generation (a full cover letter ~110 s).
  A GPU or a smaller quantised model would improve UX; this is a hardware limit,
  not a code defect.
- No hosted provider key is configured, so the hosted-free-tier fallback path is
  implemented but **unverified**. It must not be reported as working.
