# COMPLETE BASELINE ARCHITECTURE AUDIT

**Repository:** `C:\Users\amitk\jobpilot-pro`
**Protected working branch:** `feature/production-readiness` (created from `a9c9522`)
**Baseline commit:** `a9c9522` — "backend: complete JWT authentication security verification & cleanup"
**Date:** 2026-11-29 → 2026-11-30

---

## 1. Protected baseline snapshot

| Item | Value |
|---|---|
| Branch | `release/hardening-v3` (protected); new branch `feature/production-readiness` created from `a9c9522` |
| Current commit | `a9c9522` (backend JWT security completion) |
| New branch | `feature/production-readiness` |
| Working-tree changes | `BACKEND_JWT_SECURITY_VERIFICATION_REPORT.md` (modified) |
| Untracked files | `POSTGRESQL_INTEGRATION_VERIFICATION_REPORT.md`, `POSTGRESQL_LOCAL_TEST_ENVIRONMENT_PLAN.md`, `backend/__init__.py`, `backend/test_config.py`, `backend/test_routes.py` |
| Database (dev) | `dev.db` (SQLite, present, NOT to be used for destructive tests) |
| Node | `node_modules/` present; root `package.json` workspaces reference `apps/*` / `packages/*` (see discrepancy §7.2) |

### Release artifacts and SHA-256 (unmodified, protected)

| Artifact | SHA-256 |
|---|---|
| `releases/ai-jobpilot-pro-v1.0.0.zip` | `9a4d04503018f1eb4ad33ba7263c36b5dbb3adefe0b48cf57f3fb927b5b775df` |
| `releases/ai-jobpilot-pro-v2.0.0.zip` | `ecceabd532755e27c682959ebc0f89b504a5e81c4f01006f92eae85129e72e87` |
| `releases/ai-jobpilot-pro-v3.0.0-rc1.zip` | `f9d00e0bc9320292d3e4938597d82d3fb8725bfcf61c5ace52830685431b9012` |
| `releases/ai-jobpilot-pro-v3.0.0-rc1-rollback.zip` | `704ecbdae13eb351c04d68f265d88d3f60cd91bc621161260b4dd408f8f31007` |

### Rollback artifacts
- `ai-jobpilot-pro-v3.0.0-rc1-rollback.zip` is the only rollback ZIP; no other rollback artifacts exist.
- Protected: no release ZIPs are to be modified, and history must not be rewritten.

### Baseline test results (SQLite unit suite, preserved)
- Command: `backend\.venv\Scripts\python.exe -m pytest backend/app/tests/ -q`
- Collected: 23 | Passed: 23 | Failed: 0 | Skipped: 0 | Blocked: 0
- Duration: ≈12.5s
- Note: these are SQLite-only unit tests. PostgreSQL integration is not yet performed (blocker documented in `POSTGRESQL_INTEGRATION_VERIFICATION_REPORT.md`).

---

## 2. Architecture overview

```
┌─────────────────────────────┐   Chrome (Google Chrome only)
│  extension/  (MV3, React18) │  Popup/Options/Content scripts + background SW
└──────────────┬──────────────┘
               │ message + storage
┌──────────────▼──────────────┐
│  frontend/  (Next.js15→3000) │  Dashboard / job search / resume studio / AI copilot
└──────────────┬──────────────┘
               │ REST API (JWT, Bearer)
┌──────────────▼──────────────┐
│  backend/  (FastAPI)        │  /api/v1/*  — auth, users, jobs, resumes, applications,
│  app/api/*  (18 routers)    │    automation, jobs, companies, screening, interviews,
│  app/core/  (dependency,    │    notifications, subscriptions, interview, audit,
│             security)       │    ai-usage, search-history
│  app/db/   (SQLAlchemy33,   │  Alembic migration 3806ee51c4d5
│             1 migration)    │
│  app/services/              │  ai, job, match, resume, user, work_experience
│  app/schemas/               │  Pydantic v2 models
└──────────────┬──────────────┘
               │
┌──────────────▼──────────────┐
│  PostgreSQL (upcoming,      │  test database `jobpilot_test` per approved plan
│  jobpilot_test role)        │
└──────────────┬──────────────┘
               │
┌──────────────▼──────────────┐
│  Ollama 127.0.0.1:11434/v1  │  AI provider (mock provider available)
└─────────────────────────────┘
```

---

## 3. Component inventory and baseline classification

### Backend (FastAPI, `backend/app/`)

**Fully implemented and verified:** (baseline evidence)
- JWT authentication dependency + protected `/me`, `/me/profile`, `/me/profile` (patch `a9c9522`).
- User registration, login, logout, password hashing.
- Job CRUD + match endpoints (authentication enforced).
- Application tracking, resume, cover-letter, company, screening, interview, notification, subscription routers present.
- Migration `3806ee51c4d5_create_initial_33_tables.py` creates all 33 tables.

**Implemented but not verified:**
- All API endpoints' full business flow (backend suite is SQLite unit-only; PostgreSQL integration not run — `POSTGRESQL_INTEGRATION_VERIFICATION_REPORT.md`).
- Application-document linking, automation task execution, subscription billing flows.
- Rate limiting (configured as placeholder; not proven end-to-end).
- CORS security posture.

**Partially implemented / broken:**
- Root `package.json` workspaces point to `apps/extension`, `apps/web`, `packages/*`; the actual directories are `extension/` and `frontend/`. Package manager config is stale/inaccurate.

**Missing:**
- Multi-provider AI routing config at the code level (config only lists `ollama` default; provider registry is incomplete — see §5).
- Structured output validation for AI responses is unverified.
- DBMS-independent transaction semantics are not exercised (SQLite unit suite doesn't cover Postgres DDL/transactions).

### Frontend (Next.js 15 + React 19, `frontend/`)

**Fully implemented and verified:** (baseline evidence)
- Next.js project skeleton: `app/`, routing, build scripts.
- Component/route structure present, Tailwind CSS v4 configured.

**Implemented but not verified:**
- Dashboard job discovery summary, recommended jobs, application progress, activity feed, AI insights, follow-up reminders.
- Navigation items: Dashboard, Find Jobs, Recommended Jobs, Resume Studio, Cover Letters, Applications, Interview Preparation, Career Copilot, AI Settings, Profile, Preferences.
- Dashboard load, data fetching, error handling, loading states, responsive layout, accessibility, keyboard navigation, empty states.

**Missing / unverified:**
- Any real user interaction (the app has not been launched in a browser during this baseline).

### Chrome extension (MV3, React 18, `extension/`, Vite)

**Fully implemented and verified:** (baseline evidence)
- MV3 skeleton: `manifest.json`, service worker, popup, options, content scripts, Vite build.

**Implemented but not verified:**
- ATS detection, form field extraction/filling, autofill for Greenhouse, Lever, Workday, SmartRecruiters, iCIMS, Taleo, SuccessFactors, Jobvite, BambooHR.
- Field mapping, confidence scoring, review screen, submission gating.
- Chrome-only acceptance tests (not run — no Chrome automation performed in this baseline).

**Missing:**
- Real ATS mock pages; documented test evidence.
- Secure credential storage for AI providers; mock-provider interface for testing.

### Database (PostgreSQL proposal)

**Implemented:** 33 SQLAlchemy models (`backend/app/db/models/`), 1 Alembic migration.
**Not yet verified:** data ownership/access-control rules at the DB level, cascade-delete behavior, transaction handling, connection pooling — these run only on SQLite today.

### AI provider architecture

**Unverified / incomplete:**
- Provider registry is not fully implemented. Config (`config.py`) defaults to `ollama` on `http://127.0.0.1:11434/v1` (model `gemma4:12b`).
- Multi-provider support listed (OpenAI, Anthropic, Google, OpenRouter, Ollama, LM Studio, custom) — no code-level routing or fallback implementation verified.
- Usage/cost tracking (`ai_usage_logs` model) present; usage accounting not implemented.

---

## 4. Known limitations and risks (baseline)

| # | Limitation | Impact |
|---|---|---|
| L1 | Root `package.json` workspaces target `apps/*`/`packages/*`; real dirs are `frontend/`/`extension/`. `npm install:all` will fail as written. | Build orchestration broken. |
| L2 | `CREATE_ALL_ON_START=True` auto-creates tables on startup when `ENVIRONMENT=development`. If accidentally true in production, Alembic is bypassed. | Schema drift risk. |
| L3 | Backend version in `config.py` is `1.0.0`, but the project milestone is `3.0.0`. | Version drift; release artifact mismatch. |
| L4 | Product version in root `package.json` is `1.0.0`; `backend/app/config.py` `VERSION=1.0.0`. Milestone deliverable version is `3.0.0`. | Version mismatch across frontend/backend. |
| L5 | SQLite unit suite only — no PostgreSQL integration. | No evidence of PostgreSQL readiness. |
| L6 | AI provider registry incomplete (single default only; no routing/fallback). | Cannot route tasks to OpenAI/Anthropic/Google/OpenRouter/LM Studio. |
| L7 | No documented synthetic ATS mock pages. | No evidence for ATS autofill claims. |
| L8 | `dev.db` present in the repo root (SQLite development DB). | Must be excluded from any release and never used for destructive tests. |
| L9 | Job discovery sources (Greenhouse, Lever, Ashby, Workday, SmartRecruiters, iCIMS, Jobvite, BambooHR) are declared but no working adapters exist. | Assertion-only integrations. |
| L10 | No performance baseline captured. | Cannot prove reliability or scalability claims. |

---

## 5. AI provider routing gap (critical baseline finding)

`backend/app/services/ai.py` and `config.py` currently reference a single Ollama endpoint. The master plan requires task-based routing across OpenAI, Anthropic, Google, OpenRouter, Ollama, LM Studio, and custom OpenAI-compatible endpoints, with fallback, timeouts, retry, usage/token accounting, and structured-output validation.

**Action required:** build and verify a provider registry with task routing before any AI feature can be claimed implemented or verified.

---

## 6. Frontend/extension discrepancy (critical baseline finding)

- The actual frontend lives in `frontend/` (Next.js 15); the actual extension lives in `extension/` (Vite + React 18).
- The root `package.json` workspaces claim `apps/extension` and `apps/web`. The `apps/` and `packages/` directories do not exist.
- **Action required:** reconcile package/workspace config before any `npm install:all`/`build:extension`/`build:web`.

---

## 7. Phase 0 conclusions

- The repository is in **release/hardening-v3** at `a9c9522`, protected.
- `feature/production-readiness` branch created as the working branch.
- Backend is a FastAPI app with 18 routers, 33 SQLAlchemy models, and 1 Alembic migration; SQLite unit suite passes (23/23), but PostgreSQL integration is not yet performed.
- Frontend (Next.js 15) and extension (Vite/React 18) skeletons exist but have not been launched in a browser.
- Multiple version and workspace discrepancies must be reconciled before production readiness.
- AI provider routing, ATS mock pages, and database-versioned tests remain to be implemented and verified.

---

*Report generated from the actual protected baseline at `a9c9522`. No feature claims are made beyond the documented baseline evidence.*
