# PHASE 0 — BASELINE AUDIT REPORT

**Project:** AI JobPilot Pro (Job-auto-fill)
**Source of truth:** https://github.com/AmitKr9958/Job-auto-fill
**Published branch:** `github/publish-job-auto-fill`
**Published commit:** `6ad50820a5264d6670e8ebdbe349556084a070d3`
**Working branch:** `feature/production-hardening` (created from published commit, clean tree)
**Date:** 2026-11-30
**Host:** Windows 10 (amitk), MSYS bash + native Windows tools

---

## 1. Repository verification

| Item | Result |
|---|---|
| Repository access (HTTPS clone) | OK — public repo, 383 files |
| Published branch | `github/publish-job-auto-fill` (single branch) |
| Published commit | `6ad50820a5264d6670e8ebdbe349556084a070d3` ✓ verified |
| Branch `github/publish-job-auto-fill` | up to date, clean working tree |
| Remote branches | 1 (`github/publish-job-auto-fill`) |
| Tags | none |
| Feature branch `feature/production-hardening` | created ✓

## 2. Technology stack (as inspected)

| Layer | Technology | Notes |
|---|---|---|
| Backend | FastAPI + SQLAlchemy 2.x + Alembic + JWT (python-jose) + Passlib/bcrypt | `backend/app/main.py` is the app factory |
| Database | PostgreSQL 17 (production target); in-memory SQLite used for test isolation | Alembic migration `3806ee51c4d5_create_initial_33_tables.py` (33 ORM models) |
| Frontend | Next.js 15.3.3 + React 19.1 + Tailwind CSS 4 | `frontend/src/app/page.tsx` + 2 components |
| Extension | Vite 5 + React 18 + vite-plugin-web-extension (Manifest V3) | `extension/src/` |
| AI providers | Ollama (default, `http://127.0.0.1:11434/v1`, `gemma4:12b`); OpenAI-compatible endpoints | `backend/app/config.py` AI settings |

## 3. Environment provisioning (performed for verification)

| Item | Result |
|---|---|
| Backend Python deps | Installed (fastapi, sqlalchemy, alembic, pydantic, jose, passlib, bcrypt, redis, httpx, multipart, asyncpg, greenlet, email-validator) — `ALL IMPORTS OK` |
| PostgreSQL | 17 installed via winget; `jobpilot_test` role + database created on 127.0.0.1:5433 (server running, PID 9144) |
| Frontend deps | `npm install` OK (in `frontend/` and `extension/`) |
| AI provider | Ollama 0.40.19 running with `gemma4:12b` (11.9B) |

## 4. Baseline test results (run against the published commit)

```
$ DATABASE_URL=postgresql+psycopg2://jobpilot_test:jobpilot_test@127.0.0.1:5433/jobpilot_test \
  python3 -m pytest backend/app/tests/ -v
```

**Result: 34 passed, 0 failed, 0 skipped, 0 blocked (33.93s, exit 0)**

| Suite | Tests | Result |
|---|---|---|
| SQLite unit suite (`test_users.py`) | 23 | PASS |
| PostgreSQL integration suite (`test_postgres_integration.py`) | 11 | PASS |
| **Total** | **34** | **PASS** |

## 5. Key files inspected (source audit)

- **Backend entry:** `backend/app/main.py` — app factory, 15 routers under `/api/v1/*`
- **Config:** `backend/app/config.py` — pydantic-settings, default Postgres URL, AI settings, `CREATE_ALL_ON_START`
- **DB layer:** `backend/app/db/session.py` (sync + async engines), `base.py` (Base + mixins)
- **Models:** 33 ORM models (`backend/app/db/models/`)
- **Services:** `ai.py`, `job.py`, `match.py`, `resume.py`, `user.py`, `system_services.py`
- **Schema validation:** `backend/app/schemas/` (Pydantic v2)
- **Auth dependency:** `backend/app/core/dependency.py` (JWT → current user, 401 on missing token)
- **Frontend:** `frontend/src/app/page.tsx` (dashboard client), `components/growth-monitoring-widget.tsx`, `stat-card.tsx`
- **Extension:** `extension/src/{manifest-config in vite.config.ts, background/background.ts, content/content.ts, lib/*}`

## 6. Defects / gaps identified so far (do-not-trust placeholders or known issues)

1. **Backend** — several pydantic `Config` class-based `config` (deprecation warnings; V2 → `ConfigDict` advised).
2. **Extension** — no static `manifest.json` at extension root; manifest is configured via `vite-plugin-web-extension` (`vite.config.ts`). Manifest is generated at build.
3. **Monorepo mismatch** — root `package.json` declares workspaces `["packages/*", "apps/*"]` and a script `build:web` → `cd apps/web`; the actual frontend lives at `frontend/` (standalone). `apps/web/` does not exist. This is a documentation/script mismatch, not a runtime failure.
4. **Existing reports** — repo contains ~20 reports (FINAL_TEST_REPORT.md, BACKEND_POSTGRESQL_INTEGRATION_REPORT.md, etc.) claiming various PASS results. These were written against the *current* GitHub version only after re-running; no assumption that old PASS results still hold.

## 7. Unresolved for this phase

- Frontend production build (in progress)
- Extension production build (in progress)
- GitHub write access — no `gh` login configured; cannot push branches until a token is supplied by owner (see §8).

## 8. GitHub write-access blocker (recorded, not resolved)

`gh auth status` → "not logged into any GitHub host". No token/credential is stored on this host. The owner must supply a GitHub token/OR provide access for the publication steps in Parts 17 & 20. Deliberately **not** asking the owner to paste secrets into chat; a GitHub token may be placed only in a repository-secrets/personal-access-token flow the owner controls, or via the OAuth browser flow driven by the owner.

---

**Phase 0 verdict:** Baseline audited and verified. Branch created. Test suite green. Backend deps, Postgres, frontend, and extension tooling all present. Remaining: builds (in progress), then implementation phases.
