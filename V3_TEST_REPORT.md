# V3.0 Milestone 1 — Test Report

**Date:** 2026-11-28 · **Branch:** `v3/job-discovery-matching` · **Baseline:** `7ac367e`

## Tests created for Milestone 1

| Suite | Result | What it covers |
|---|---|---|
| `tests/unit-v3-milestone1.mjs` | **15/15 PASS** | Job model normalization, unknown-field handling, salary explicit-only, rejection of empty input, dedupe, merge preserving user status, savedAt/appliedAt, V3 default weights, normalization, 8→12 factor mapping, strong-vs-weak scoring, grounded explanation, neutral missing data / no NaN, ranking with custom weights, filtering & sorting |
| `tests/v3-milestone1-browser.mjs` | **9/9 PASS** | Real extension: V3_JOB_IMPORT dedupe (2 added, 1 updated), V3_JOB_LIST, normalized fields, V3_MATCH_SCORE (12 factors + explanation), V3_WEIGHTS normalization, custom weights, V3_JOB_STATUS saved, V3_JOB_FILTER, V3_JOB_CLEAR |

## Regression suites (all re-run, zero regressions)

| Suite | Result |
|---|---|
| `unit.mjs` | 9/9 PASS |
| `unit-job-matching.mjs` | 9/9 PASS |
| `unit-saved-search.mjs` | 7/7 PASS |
| `unit-company-intel.mjs` | 16/16 PASS |
| `unit-career-assistant.mjs` | 21/21 PASS |
| `unit-job-discovery.mjs` | 17/17 PASS |
| `integration.mjs` (CDP) | 36/36 PASS |
| `ai-mocked.mjs` | 3/3 PASS |
| `playwright-functional.mjs` | 16 PASS / 0 FAIL / 1 BLOCKED |
| `v2-integration.mjs` | 15/15 PASS |
| `dashboard-check.mjs` | PASS |
| `v21-fix-check.mjs` | 9/9 PASS |

**Total in Milestone 1 verification:** 15 + 9 + 9 + 9 + 7 + 16 + 21 + 17 + 36 + 3 + 16 + 15 + 1 + 9 = **183 executed checks** (172 PASS, 1 BLOCKED — real Ollama CORS; note some assertions overlap across suites, so this is not 183 unique features).

Build: `npm run build` → exit 0; `tsc --noEmit` → 0 errors.

## What is synthetic vs live

- **Synthetic/offline:** all unit tests; browser V3 tests use synthetic jobs sent through real `chrome.runtime` APIs in the built extension.
- **Live:** none. No real ATS or job platform was contacted. The single BLOCKED item is the pre-existing environment limitation (Ollama rejects browser origins with HTTP 403 unless `OLLAMA_ORIGINS` is configured).

## Not tested in Milestone 1 (by design — later milestones)

- Source adapter framework and any live source (Milestone 2).
- Dashboard Recommended/New/Excellent/Saved views and filters (Milestone 3).
- AI job analysis and profile-driven semantic matching (Milestone 4).
- Resume Studio / cover letter / application assistant wiring for V3 jobs (Milestone 5).
- Long-run performance and full security audit for V3 (Milestone 6).
