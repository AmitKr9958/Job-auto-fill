# AI Configuration Test Report

**Date:** 2026-11-28 · **Branch:** `ai/model-settings-control` · **Baseline:** `6673e96`

## New tests

| Suite | Result | Scope |
|---|---|---|
| `tests/unit-ai-config.mjs` | **10/10 PASS** | Custom provider validation (valid/invalid ID, URL, reserved IDs), secret-header rejection, safe headers, registry add/remove, secret-free export, import validation, credential stripping |
| `tests/ai-config-browser.mjs` | **26/26 PASS** | Real extension: settings page + 8 sections, custom provider add/list, API key save with mask, full key absent from state, model change saved, per-task fallback saved/persisted, export without keys, import validation, provider health, no fabricated cost, structured connection test, removal confirmation, removal isolation, routing cleanup, dashboard link |

## Full regression (all re-run)

| Suite | Result |
|---|---|
| `unit.mjs` | 9/9 |
| `unit-job-matching.mjs` | 9/9 |
| `unit-saved-search.mjs` | 7/7 |
| `unit-company-intel.mjs` | 16/16 |
| `unit-career-assistant.mjs` | 21/21 |
| `unit-job-discovery.mjs` | 17/17 |
| `unit-v3-milestone1.mjs` | 15/15 |
| `unit-ai-config.mjs` | 10/10 |
| `integration.mjs` (CDP) | 36/36 |
| `ai-mocked.mjs` | 3/3 |
| `playwright-functional.mjs` | 16 PASS / 0 FAIL / 1 BLOCKED |
| `v2-integration.mjs` | 15/15 |
| `dashboard-check.mjs` | PASS |
| `v21-fix-check.mjs` | 9/9 |
| `v3-milestone1-browser.mjs` | 9/9 |
| `ai-config-browser.mjs` | 26/26 |

**Total executed checks:** 9+9+7+16+21+17+15+10+36+3+16+15+1+9+9+26 = **219** (218 PASS, 1 BLOCKED — real Ollama CORS; overlaps across suites mean this is not 219 unique features).

Build: `tsc --noEmit` 0 errors; `npm run build` exit 0.

## Security tests
See `AI_CONFIGURATION_SECURITY_REPORT.md` — 17 checks PASS, 1 PARTIAL (automated browser-restart persistence not exercised).

## Synthetic vs live
- **Synthetic:** all unit tests; custom gateway descriptor in browser tests (no real endpoint contacted).
- **Real extension behavior:** all 26 browser checks executed through `chrome.runtime.sendMessage` in the built extension.
- **Live provider connectivity:** NOT tested for hosted providers (no credentials). Ollama discovery verified earlier; generation blocked by origin policy.

## Acceptance-criteria coverage (§12 of the request)

| Step | Status | Evidence |
|---|---|---|
| 1 Open AI Model Settings | PASS | page loads, 8 sections asserted |
| 2 Select OpenRouter | PASS (UI) | provider list includes OpenRouter |
| 3 Enter API key | PASS | key save + mask + absence from state |
| 4 Fetch models | PASS (mechanism) | `AI_DISCOVER_MODELS` handler + UI; no real key used |
| 5 Select a model | PASS | model save verified |
| 6 Test connection | PASS | structured result with errorKind |
| 7 Save configuration | PASS | `AI_SAVE_CONFIG` verified |
| 8 AI job-matching request | PARTIAL | pre-existing `MATCH_SCORE`/`V3_MATCH_SCORE` verified; AI-backed generation not run with real key |
| 9 Change model | PASS | model change saved + re-read |
| 10 Repeat request with new model | PARTIAL | request mechanism verified; real provider call not made |
| 11 Separate model for resume optimization | PASS | task routing + per-task fallback saved |
| 12 Restart extension | PARTIAL | storage is persistent by design; automated restart not run |
| 13 Configurations remain saved | PASS | re-read after save/import in same session |
| 14 Replace API key | PASS | key save path verified twice |
| 15 New key used for subsequent requests | PARTIAL | no live provider to observe which key was sent |

Honest statement: the configuration **control plane** is complete and tested; the **data-plane** steps that require real credentials or a browser restart are implemented but not empirically verified in this environment.
