# Production Readiness Baseline — JobPilot Pro

**Audit Date:** 2026-12-05
**Repository:** `https://github.com/AmitKr9958/Job-auto-fill`
**Branch:** `feature/production-hardening`
**Base Commit:** `94c348f6d993a880839b513e1cdff56307c194f8` (+ local uncommitted working-tree changes)
**Default Remote Branch:** `github/publish-job-auto-fill` (unchanged)

## 1. Baseline Verification Snapshot

| Component | Baseline Result | Notes |
|---|---|---|
| Backend `pytest app/tests -q` (SQLite) | **113 passed, 4 skipped, 0 failed** (97.08s) | 3 live-AI skips (`RUN_AI_LIVE=1`), 1 Postgres module skip (`RUN_POSTGRES_TESTS=1`) |
| Backend Postgres Integration (`test_postgres_integration.py`) | **11 passed, 0 failed** (35.32s) | Executed against local PostgreSQL 17 `jobpilot_test` |
| Backend Regression Tests (`test_regressions.py`) | **6 passed, 0 failed** (4.82s) | Covers uncommitted `saved_jobs`, `match.py`, `job.py`, `application_router.py` |
| Live Job Discovery (`test_job_discovery.py` + direct API) | **12 passed**; Arbeitnow (`300` rows) & Remotive (`16` rows) live | Adzuna requires free `ADZUNA_APP_ID`/`ADZUNA_APP_KEY` |
| `pip-audit` (backend `.venv`) | **0 vulnerabilities** | Clean |
| Frontend `tsc --noEmit` | **0 errors** | Clean |
| Frontend `npm run build` | **PASS** (`next build`, Next.js 16.5.0, 10 routes) | Clean |
| Frontend `npm run lint` | **FAIL** | `next lint` fails on Next.js 16.5 (`Invalid project directory: .../frontend/lint`) |
| Frontend `npm audit --audit-level=high` | **0 vulnerabilities** | Clean |
| Extension (`apps/extension`) `npm run build` | **PASS** (6 MV3 bundles emitted) | Clean |
| Extension `npm audit --audit-level=high` | **0 vulnerabilities** | Clean |
| Render Staging (`jobpilot-pro-api-staging.onrender.com`) | **200 OK** (`/api/v1/health`, `/api/v1/version`) | Serving `94c348f`, `srv-dc9ea4rm8hqs7394h6gg`, `database: ok` (sleeps on idle) |
| Vercel Frontend (`jobpilot-pro.vercel.app`) | **WRONG APP** | Confirmed `safeintel.net` Pages/App router app, not this repo |
| Local Ollama (`127.0.0.1:11434`) | **Running (`0.40.20`)** | Models present: `qwen2.5:3b`, `qwen3.5:0.8b`, `qwen3.5:2b`, `qwen3.5:4b`, `gemma4:12b`, `nemotron-3-ultra:cloud` |

## 2. Severity-Ranked Defects Identified

### CRITICAL
1. **Production `SECRET_KEY` lacks fail-closed startup check** (`backend/app/config.py:38`, `backend/app/main.py:40-45`) — Default dev key is accepted even when `ENVIRONMENT=production`.
2. **Client-spoofable `X-Forwarded-For` login throttle** (`backend/app/api/auth_router.py:20-27`) — Uncommitted edit takes left-most `X-Forwarded-For` entry, letting attackers spoof fresh IPs to bypass the 8-attempt brute-force lock. Needs right-hand proxy hop handling + per-email throttle.
3. **Extension storage key mismatch (`sync` vs `local`)** (`apps/extension/src/ai-settings/ai-settings.tsx:142-144` vs `ai-router.ts:179-182`, `ai-client.ts:105-106`) — Remote Render backend URL saved in AI Settings is ignored by the router/client, which always reads `chrome.storage.local` and falls back to `http://localhost:8000`.
4. **Extension Ollama model mismatch (`gemma4:12b` vs `qwen2.5:3b`)** (`apps/extension/src/lib/providers.ts:37`, `ai-client.ts:45,246`, `storage.ts:108`) — Causes HTTP 400 rejection from backend `/api/v1/ai/chat/completions` (`AI_MODEL=qwen2.5:3b`).
5. **Extension job sync omits Auth JWT & misparses paginated response** (`apps/extension/src/background/background.ts:864-880,1084-1094`, `popup/popup.tsx:128-135`) — Sends unauthenticated `GET /api/v1/jobs` (401) and treats `{ items: [...] }` as an array.
6. **No secure Frontend <-> Extension <-> Local Ollama bridge** (`frontend/next.config.js:12-21`, `apps/extension/public/manifest.json`) — Vercel frontend cannot reach user's home `127.0.0.1:11434` via Render, and has no extension/companion bridge.

### HIGH
7. **Uncommitted migration `f4b8d2e6c910_fix_saved_job_uniqueness.py` breaks SQLite and non-fresh Postgres** — `op.create_unique_constraint` raises `NotImplementedError` on SQLite and lacks idempotent inspection on Postgres.
8. **DOCX ZIP-bomb & XML entity risk in resume upload** (`backend/app/api/resume_router.py:60-73`, `services/resume.py:99-103`) — Only checks compressed upload size (`<= 10 MB`), not uncompressed entry/archive size or `<!DOCTYPE`/`<!ENTITY`.
9. **Self-service subscription privilege escalation** (`backend/app/api/subscription_router.py:18-22`) — Any authenticated user can self-assign arbitrary `plan` and `status="active"`.
10. **Unbounded AI prompt payloads & destination allowlist bypass outside proxy** (`backend/app/schemas/others.py:204-245`, `backend/app/services/ai.py:37-39,105-155`) — `ResumeOptimizeIn`, `CoverLetterGenerateIn`, `ScreeningAnswersGenerateIn` lack size/count limits; `services/ai.py` does not validate destination host/HTTPS.
11. **Extension legacy `ai-client.ts` bypasses router & retains paid model defaults** (`apps/extension/src/background/background.ts:904`, `ai-client.ts:53,61`, `providers.ts:27-36`) — `taskFallbacks` UI is also unwired in `ai-router.ts:294`.
12. **Missing UI coverage in `frontend/src` for existing backend capabilities** — Screening answers, interview prep, tailored resume versions/download, saved searches, notifications/reminders, saved-jobs view, and persisted cover letters.
13. **ATS adapter selectors unused & `adapterLabelHint` DOM bug** (`apps/extension/src/lib/ats-adapters.ts:58-66`).

### MEDIUM
14. **`next lint` failure in `frontend/package.json`** (`next lint` incompatible with Next.js 16.5.0).
15. **Alembic `env.py:get_url()` driver stripping bug & unclosed connection** (`backend/app/db/migrations/env.py:30-37,56-65`).
16. **Bcrypt >72-byte password unhandled 500 on `/register`** (`backend/app/schemas/user.py:13,19`, `core/security.py:33-41`).
17. **AI usage crash in `explain_match` (`user_id=None`) & raw exception logging** (`backend/app/services/ai.py:500-530`, `ai_match.py:125`).
18. **`analytics_router.py` duplicate join when both date filters are set + SQLite `FLOOR()` + missing soft-delete filters** (`backend/app/api/analytics_router.py:73-153`).
19. **Scheduler DB session leak, missing `db.commit()` in `interview_router`, `create_bulk` rollback bug** (`services/scheduler.py:125`, `api/interview_router.py:25`, `services/job.py:93`).
20. **Unvalidated URL schemes (`javascript:` vector)** in job/application schemas & `resume_router.py` unsanitized download filename + `POST /resumes` unchecked `file_type`.
21. **Frontend `downloadResume` skips `apiBase()` guard** (`frontend/src/app/resume/page.tsx:646-652`) + missing Work Experience dates/delete, Education, Certifications UI.
22. **Duplicate legacy `extension/` directory with built `dist/`** risks loading wrong unpacked extension.

### LOW
23. **CORS `allow_methods=["*"]`/`allow_headers=["*"]`**, missing `Cache-Control: no-store` on `/resumes`, `/applications`, `/cover-letters`, `/ai`.
24. **Dead `_DEV_TOKEN` in `dependency.py`**, dev SQL `echo=True` PII logging, dead buttons in `apps/extension/src/popup/popup.tsx:381-386`.
