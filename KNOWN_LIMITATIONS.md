# KNOWN LIMITATIONS — AI JobPilot Pro v3.0

**Current state:** `release/hardening-v3` @ HEAD `12790ea` (baseline v2.0.0 baseline preserved; v1/v2 rollback ZIPs untouched).

## P0 — must be resolved before any user-facing release

1. **Backend test suite cannot collect/run (environment defect, reproduced)**
   - Symptom: `python -m pytest backend/app/tests/test_users.py -q` → 11 setup errors, all `sqlalchemy.exc.InvalidRequestError: Table 'audit_logs' is already defined for this MetaData instance`.
   - Root cause: during pytest collection on this host, the ORM models are compiled under two module-name chains against the same declarative Base — the normal `backend.app.*` chain AND a loose top-level `app` package chain (`backend/app/__init__.py` as module `app`). The two classes register `audit_logs` twice.
   - Remediated in this branch: imports normalized (`backend/app/db/models/audit_logs.py`, `backend/app/db/session.py`); `backend/app/tests/conftest.py` now purges preloaded top-level `app.*` modules before the ORM chain and asserts none appear in the fixture.
   - Status: **BLOCKED as a harness environment defect**, mitigations committed, root cause not fully identified (pytest import-path behavior in this host config); requires a deeper pytest-platform investigation.

## P1 — strongly recommended fixes before release

2. Live AI generation is NOT verified. Ollama's only installed model is `gemma4:12b` (8.0 GB): `/api/tags` and `/api/version` are 200, but `chat/completions` did not complete within a 180 s budget on this host (cold-start inference latency). Browser-origin generation is also rejected (403) unless the Ollama daemon `OLLAMA_ORIGINS` allows the extension origin. Hosted providers (OpenAI, Anthropic, Gemini, OpenRouter, DeepSeek, Groq, Together, Fireworks, Mistral, xAI) have no credentials configured. **Action:** user-configured AI key(s) or `OLLAMA_ORIGINS` allow-list; hardware/jitter check for inference time; re-verify generation with a longer budget before release.
3. Frontend panel functionality flagged in previous audit (Resume Optimization and Cover Letter panels of the dashboard) — marked P1-1 / P3-1 in the earlier `PRODUCTION_READINESS_REPORT.md`; no live end-user verification of those panels was performed in this session.

## P2 — documented limitations

4. **Live platform testing is not possible in this environment.** Job discovery: adapters/synthetic tests only (15/15 v2-integration, 17/17 unit). No live platform verified (terms, rate limits, robots, auth, anti-bot). ATS platforms (Workday, Greenhouse, Lever, Ashby, iCIMS, SmartRecruiters, Taleo, SuccessFactors, Oracle): synthetic/mocked only — **not demonstrated** against a live system. Resumes/cover letters: PDF/DOCX real-file E2E NOT TESTED (unit/parsing tests exist). No paid services used.
5. Application workflows (Workday/Greenhouse/Lever/Ashby/iCIMS/SmartRecruiters/Taleo/SuccessFactors/Oracle) are adapters-only; field mapping, screening-answer handling, and duplicate-prevention need live-synthetic verification before any optional paid/enterprise deployment.
6. Performance metrics not measured (startup times, render, DB, AI latency) — `PERFORMANCE_REPORT.md` lists only verified measurements.
7. Job discovery is multi-source (company career pages, Google hints) but platform-level live discovery was not validated; synthetic jobs and sources listed in `apps/extension/tests/results` are from earlier release cycles.
8. No live credentials for hosted providers (AI) — only Ollama is locally available; communication checks have not been performed.

## User-required actions before broad release

- Set `OLLAMA_ORIGINS` to allow the browser extension origin (or use a CORS-enabled gateway for Ollama).
- Provide API credentials for hosted providers if AI live generation is desired.
- Confirm dashboard panel functionality with the P1 items above (user session review recommended).
- Run a browser profile load test (`python -m playwright run tests/playwright-functional.mjs` style) in the target browser before publishing.
