# RELEASE NOTES — JobPilot Pro v3.1.0

**Release Date:** 2026-12-07 (IST)  
**Branch:** `feature/production-hardening`  
**Extension Release Package:** `releases/ai-jobpilot-pro-v3.1.0.zip` (`369,997` bytes, MV3 `3.1.0`)  
**Extension SHA-256:** `4e9f65cb5b41048cfc351e389a5c8f59f9f7d2e1db6488b34eb3d65af4050e19`  
**Status:** **CONDITIONALLY READY** (Local, CI, Extension & Vercel Preview Ready; Render Staging Blocked)

---

## What Changed & Was Verified in This Release Gate

- **Full-Stack PostgreSQL 17 Verification (`168 passed, 0 failed, 0 skipped`):**
  - Verified all 17 backend test modules against PostgreSQL 17 (`jobpilot_test`, Alembic head `e3f7a9c1b204`, `39` tables, `49` FK constraints) and live local Ollama (`qwen3.5:0.8b`).
  - Added and passed `test_sqli_expired_jwt_and_cross_user_idor_matrix` (expired JWT `401`, SQLi safety on `POST /api/v1/jobs/search`, cross-user `404` IDOR protection) and `test_fk_constraint_rollback_and_reconnect_recovery` (`IntegrityError` rollback + `sync_engine.dispose()` recovery).
- **Playwright Production-Build E2E (`9 passed, 0 failed`):**
  - Added and executed end-to-end acceptance (`e2e_release_gate.mjs`) against PostgreSQL 17 (`ENVIRONMENT=staging`, `CREATE_ALL_ON_START=false`) covering auth recovery routes, signup/login/expired JWT, job save/filter/track, overview Recharts across 4 viewports + 500 error recovery, encrypted resume upload/download, application submit gate + CSV + interview CRUD, automation pause/resume persistence, settings preference save + password-change global token revocation + keyboard navigation (`0` console/page/5xx errors).
- **Chrome MV3 Extension v3.1.0 (`19 PASS, 0 FAIL, 1 BLOCKED`):**
  - Chrome-only Manifest V3 (`apps/extension/dist/manifest.json`), `9/9` core unit checks, `6/6` universal engine checks, and `19/20` headless Chrome CDP functional checks (`1` screening AI path cleanly `BLOCKED` pending authenticated AI endpoint).
  - Stabilized test fixture load timing and extension message-channel retry in `apps/extension/tests/playwright-functional.mjs`.
- **Security & Build Hygiene:**
  - `0` vulnerabilities across `pip-audit --local`, `frontend` `npm audit` (`409` packages), and `apps/extension` `npm audit --audit-level=high`.
  - `0` secrets matched across tracked directories; `FINAL_STATIC_LOCAL_HITS=0` in `frontend/.next/static`.

---

## Rollback Plan

- Previous release ZIPs remain preserved under `releases/` and checksum verification is anchored by `releases/ai-jobpilot-pro-v3.1.0.zip.sha256`.
- Database downgrades follow Alembic revision chain from `e3f7a9c1b204` after taking a verified `pg_dump -Fc` snapshot.
- `main` branch and external `jobpilot-pro.vercel.app` remain untouched.
