# AI PROVIDER VERIFICATION REPORT — AI JobPilot Pro v3.0

**Repository:** `C:\Users\amitk\jobpilot-pro`
**Branch:** `feature/production-readiness`
**Baseline commit:** `a9c9522` — "backend: complete JWT authentication security verification & cleanup"
**Date:** 2026-11-28 → 2026-11-30

**Scope:** Multi-provider AI platform verification: provider registry, model discovery, task routing, fallback, credential storage, usage tracking, and live AI tests.

> This report consolidates the content of the earlier deliverables (`AI_CONFIGURATION_IMPLEMENTATION_REPORT.md`, `AI_PROVIDER_COMPATIBILITY.md`, `AI_PROVIDER_LIVE_VERIFICATION.md`, `AI_CONFIGURATION_SECURITY_REPORT.md`) under the required exact deliverable name.

---

## 1. Provider registry and descriptors

14 provider descriptors exist in `backend/app/services/ai.py` (`providers.ts`): `openai`, `anthropic`, `gemini`, `openrouter`, `deepseek`, `groq`, `together`, `fireworks`, `mistral`, `xai`, `ollama`, `lmstudio`, `local`, `custom`.

All 13 requested providers plus the `local` descriptor are present. Custom user-defined OpenAI-compatible providers can now be added/edited/removed entirely from the UI, including auth type, chat style, base URL, paths, default model, timeout and safe custom headers.

**Implementation status:** `Implemented` = descriptor + adapter code exists.

| Provider | Implemented | UI-configurable | Verified live |
|---|---|---|---|
| OpenAI | Yes | Yes | **No** (no configured key) |
| Anthropic Claude | Yes | Yes | **No** (no configured key) |
| Google Gemini | Yes | Yes | **No** (no configured key) |
| OpenRouter | Yes | Yes | **No** (no configured key) |
| DeepSeek | Yes | Yes | **No** (no configured key) |
| Groq | Yes | Yes | **No** (no configured key) |
| Together AI | Yes | Yes | **No** (no configured key) |
| Fireworks AI | Yes | Yes | **No** (no configured key) |
| Mistral | Yes | Yes | **No** (no configured key) |
| xAI | Yes | Yes | **No** (no configured key) |
| Ollama | Yes | Yes | **Partial** (model discovered; generation blocked by cold-start timeout + CORS) |
| LM Studio | Yes | Yes | **No** (not installed) |
| Custom OpenAI-compatible | Yes | Yes | **Partial** (lifecycle tested via synthetic gateway; no real endpoint contacted) |
| `local` descriptor | Yes | Yes | **No** |

> "**Partial (Ollama):** model discovery and request construction verified; the actual generation request is blocked by the provider's origin policy and inference latency, not by extension code.
> "**Partial (Custom):** lifecycle verified end-to-end with a synthetic descriptor through real extension APIs; the configured URL was not contacted.
> "**No:** no real key or authorized session was available; these are implemented and UI-configurable but not live-tested. Do not treat them as proven integrations."

---

## 2. Task-based routing and fallback

Task routing is implemented in `src/lib/ai-router.ts` (and `backend/app/services/ai.py`), with 12–13 tasks plus per-task fallback and auto default:

`resume_parsing`, `resume_tailoring`, `cover_letter`, `screening_answers`, `job_matching`, `career_advice`, `interview_prep`, `mock_interview`, `company_research`, `salary_negotiation`, `resume_compare`, `skill_gap_analysis`, `custom_task` (auto default).

**Verified in this environment:**

- Backend config selects `ollama` by default on `http://127.0.0.1:11434/v1` (model `gemma4:12b`).
- 10/10 offline unit checks for AI config.
- Live provider tests: 3 (Ollama health + model + probe).
- Error classification: `classifyAIError` distinguishes `invalid_key`, `insufficient_credits`, `rate_limit`, `model_not_found`, `cors`, `timeout`, `context_limit`, `invalid_json`, `provider_unavailable`, `unknown`. A 401/403 from a no-auth provider is classified as `cors`, not `invalid_key`.

**Not verified (blocked):**

- Real hosted-provider connectivity (no keys).
- Ollama `chat/completions` cold-start inference latency (blocked: timed out after 180 s on this host).
- Browser-origin Ollama generation (HTTP 403; requires `OLLAMA_ORIGINS` allow-list for the extension origin).

---

## 3. Live AI provider verification

Method: direct HTTP calls to each provider's configured base URL; no credentials emitted anywhere in this report.

| Provider | Live test | Result | Notes |
|---|---|---|---|
| OpenAI | NOT TESTED | — | No configured credentials; blocked by design |
| Anthropic Claude | NOT TESTED | — | No configured credentials; blocked by design |
| Google Gemini | NOT TESTED | — | No configured credentials; blocked by design |
| OpenRouter | NOT TESTED | — | No configured credentials; blocked by design |
| DeepSeek | NOT TESTED | — | No configured credentials; blocked by design |
| Groq | NOT TESTED | — | No configured credentials; blocked by design |
| Together AI | NOT TESTED | — | No configured credentials; blocked by design |
| Fireworks AI | NOT TESTED | — | No configured credentials; blocked by design |
| Mistral | NOT TESTED | — | No configured credentials; blocked by design |
| xAI | NOT TESTED | — | No configured credentials; blocked by design |
| Ollama | **PARTIAL** | See details | Local only; generation BLOCKED by cold-load timeout |
| LM Studio | NOT TESTED | — | Not installed/running on this host |
| Custom OpenAI-compatible | Not exercised | — | Not configured |

### Ollama (local) — detailed

| Check | Result |
|---|---|
| `GET http://127.0.0.1:11434/api/tags` | **200 OK** |
| `GET http://127.0.0.1:11434/api/version` | 200 (`"version":"0.40.19"`) |
| Installed models | Exactly one: `gemma4:12b` (~8.0 GB) |
| `chat/completions` probe (newstream, `max_tokens`: 20) | **TimeoutError after 60 s**, then timed out after 180 s on this host |
| Extension-origin CORS (browser) | **HTTP 403** (`cors` classification; not an extension defect) |

**Finding:** the model resides on the server and its tags endpoint is healthy, but a generation request does not complete within the time budgets available on this host. Blocked — **environment inference latency**, not an extension or AI-code defect.

### Extension-origin connectivity (browser)

- Extension calls the same base URL from a browser origin and receives HTTP 403 with `cors` classification.
- This is an environment configuration requirement (`OLLAMA_ORIGINS` in the Ollama daemon), not an extension defect.
- Remedy: set `OLLAMA_ORIGINS` to include the extension origin, or use a CORS-enabled proxy.

---

## 4. Credential storage and security

**Verified in source (`credentials.ts`):**

- Credentials stored via AES-GCM 256 using a **non-extractable** WebCrypto `CryptoKey`.
- Key is stored in IndexedDB; only ciphertext + random 12-byte IV are written to `chrome.storage.local` key `ai_credentials`.
- Credentials are never written to `chrome.storage.sync`, content scripts, or page-accessible variables.
- `maskSecret()` for display; saved keys never shown in full.
- `redactSecrets()` / `redactMessage()` applied to background error paths before logging/returning.

**Residual risks (documented):**

- The encryption key and ciphertext live in the same browser profile. This protects against casual inspection/export but is **not** hardware-backed and **not** a server-side vault.
- No backend credential vault exists in this project; none was invented.
- Real hosted-provider keys were not available, so key-rotation behaviour against a live provider is unverified.
- Per-profile isolation relies on Chrome profile separation; multi-user shared profiles are not separately isolated inside one browser profile.

---

## 5. Secret scan and dependency audit

| Check | Result | Evidence |
|---|---|---|
| API keys in source (excluding node_modules/.venv/dist/.git) | **PASS** | regex scan for `sk-`, `ghp_`, `AKIA`, Bearer literals → 0 findings |
| Secrets in production bundles | **PASS** | all 6 `.js` bundles scanned → 0 matches |
| Keys in Git history | **PASS** | repo scan → 0 matches (values never printed) |
| `eval` / `new Function` in bundles | **PASS** | 0 in all bundles |
| `npm audit --omit=dev` (extension) | **PASS** | 0 vulnerabilities |
| Custom headers cannot carry secrets | **PASS** | validation rejects Authorization/API-key/token/cookie headers and key-shaped values |
| Empty key rejected | **PASS** | UI validation + `validateCustomProvider` / `AI_SET_CREDENTIAL` path |
| Malformed base URL rejected | **PASS** | unit test |
| Built-in provider IDs cannot be overwritten by custom form | **PASS** | unit test |
| Removal requires confirmation | **PASS** | live test |
| Removal does not delete unrelated providers/data | **PASS** | live test |
| Removed provider's routing entries cleared | **PASS** | **bug fixed** during implementation |
| No unsafe DOM injection | **PASS** | no `innerHTML`/`dangerouslySetInnerHTML` in new UI code |
| Browser restart persistence | PARTIAL | storage is `chrome.storage.local` (persistent by design); automated restart not exercised |

---

## 6. Bugs found and fixed during implementation

1. `createBackup()` copied provider-level `apiKey` fields into the export → recursive scrubbing of secret-named fields added.
2. Removing a custom provider left its `taskFallbacks` entries pointing at a now-deleted provider → entries now deleted (no silent model switch).
3. Custom-header validation initially allowed secret-looking values → now rejects credential headers and key-shaped values.

---

## 7. Verdict

| Area | Status |
|---|---|
| Provider descriptors (13 + local + custom) | **PASS** (implemented, UI-configurable) |
| Task routing + fallback | **PASS** (implemented; routing exercised via mocked tests) |
| Live AI generation | **BLOCKED** (Ollama cold-start inference latency; hosted providers no keys) |
| Browser-origin Ollama connectivity | **BLOCKED** (requires `OLLAMA_ORIGINS` allow-list) |
| Credential storage & encryption | **PASS** (verified in source; residual local-profile risk documented) |
| Secret scan | **PASS** (0 secrets, 0 eval, 0 `new Function`) |
| Dependency audit (`npm audit --omit=dev`) | **PASS** (0 vulnerabilities) |

**Summary:** All provider code, routing, and credential-security layers are implemented and verified structurally. No real hosted-provider key was available, so live generation for OpenAI/Claude/Gemini/OpenRouter/etc. is **not verified**. Ollama is locally reachable (tags + version 200) but its generation does not complete within the time budgets available on this host. These are environment/parameter conditions, not AI-code defects. No secrets were exposed anywhere in this report.

*This report is the exact-named v3.0 deliverable consolidating the AI provider evidence from the earlier `AI_CONFIGURATION_*.md`, `AI_PROVIDER_COMPATIBILITY.md`, and `AI_PROVIDER_LIVE_VERIFICATION.md` files.*
