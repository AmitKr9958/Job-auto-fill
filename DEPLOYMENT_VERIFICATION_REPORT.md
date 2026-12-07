# DEPLOYMENT VERIFICATION REPORT — JobPilot Pro

**Verification Date:** 2026-12-07 (IST)  
**Target Branch:** `feature/production-hardening` (`main` untouched, zero merges)

---

## 1. Deployment Matrix

| Component | Target / Identifier | Observed State | Evidence |
|---|---|---|---|
| **Frontend Web App** | Vercel project `job-auto-fill-frontend` (`prj_8yqrIgiaoXmZelayiblX5VZ0j2sH`) | **READY (HTTP 200 OK)** | Latest verified deployment `dpl_BaKqxddrkYKndU2pvYtHguhAAtMQ` (`13f1abda74816093887a1746743240a7b13b0801`); `web_fetch_vercel_url` confirmed `200 OK` on `/login`, `/automation`, `/forgot-password` with CSP, HSTS, `X-Frame-Options: DENY`, `nosniff` |
| **Production Frontend Isolation** | `jobpilot-pro.vercel.app` | **UNTOUCHED** | External unrelated application; absent from Vercel team `team_8FwZlJizSj5Nt1XjVsKGOncY` project list (`5` team projects) |
| **GitHub Actions CI** | `.github/workflows` on `13f1abda74816093887a1746743240a7b13b0801` | **PASS** | Run `47811240925` (`Backend AI proxy security tests`): `success`; Run `47811241172` (`Full project validation (Node 22 / Next.js 16.5.0)`): `success` |
| **Render Staging Backend** | Service `srv-dc9ea4rm8hqs7394h6gg` (`https://jobpilot-pro-api-staging.onrender.com`) | **BLOCKED / UNHEALTHY** | Fresh probes on `/api/v1/health`, `/api/v1/ready`, and `/api/v1/version` all returned `HTTP=000` (`curl: (28) Operation timed out ... with 0 bytes received`); no Render API key, CLI, or dashboard credentials available |
| **PostgreSQL Migrations** | Alembic head `e3f7a9c1b204` | **Verified Locally / Pending Cloud** | `39` tables, `49` FK constraints, `pg_dump -Fc` + `pg_restore` verified locally; cloud DB synchronization blocked on Render access |
| **Chrome MV3 Extension** | `releases/ai-jobpilot-pro-v3.1.0.zip` | **Verified Artifact** | `369,997` bytes; SHA-256 `4e9f65cb5b41048cfc351e389a5c8f59f9f7d2e1db6488b34eb3d65af4050e19` matches `releases/ai-jobpilot-pro-v3.1.0.zip.sha256`; MV3 `3.1.0` Chrome-only |

---

## 2. Frontend Build Integrity

- `frontend/.next` production build succeeded cleanly (`15/15` static routes) configured against `https://jobpilot-pro-api-staging.onrender.com` with **`FINAL_STATIC_LOCAL_HITS=0`** in `frontend/.next/static`.
- `npm@10.9.2 ci --dry-run` verified lockfile reproducibility (`0` exit code).

---

## 3. Required Operator Recovery Steps for Render (`srv-dc9ea4rm8hqs7394h6gg`)

1. Open Render dashboard for `srv-dc9ea4rm8hqs7394h6gg` (workspace `tea-daaqqie7bikc73flqap0`), inspect runtime/deploy failure logs, and confirm why requests time out at `0` bytes.
2. Verify runtime environment variables: `DATABASE_URL` (Neon Postgres), `SECRET_KEY`, `RESUME_ENCRYPTION_KEY`, `OAUTH_ENCRYPTION_KEY`, `BACKEND_CORS_ORIGINS`, and `REDIS_URL`.
3. Attach persistent disk at `/app/data/artifacts` (or configure object storage) and run `alembic upgrade head` (`e3f7a9c1b204`).
4. Verify HTTP `200 OK` from `/api/v1/health`, `/api/v1/ready`, and `/api/v1/version` matching the latest `feature/production-hardening` commit SHA, then run end-to-end smoke validation from `job-auto-fill-frontend`.
