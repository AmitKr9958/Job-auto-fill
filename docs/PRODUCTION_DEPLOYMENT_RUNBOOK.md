# JobPilot Pro — Production Deployment Runbook

> **Policy Guard:** Do **NOT** promote to production, merge into `main`, run production database migrations, publish the Chrome extension, or modify `jobpilot-pro.vercel.app` without explicit written release-owner approval AND prior unblocking of `STAGING ACCEPTANCE` (`srv-dc9ea4rm8hqs7394h6gg`).

---

## 1. Pre-Deployment Gate Checklist (Must ALL Be Verified Green)
1. Live staging backend (`srv-dc9ea4rm8hqs7394h6gg`) healthy (`GET /api/v1/ready` HTTP `200`, `database: "ok"`) and `GET /api/v1/version` matching target commit SHA.
2. Live staging frontend (`job-auto-fill-frontend`) end-to-end Playwright walkthrough passed against the live Render staging API.
3. GitHub Actions (`full-project-validation.yml` + `backend-ai-proxy.yml`) completed green on target commit (`Dependency security audit`, `PostgreSQL migration smoke test`, `Backend full test suite`, `Chrome MV3 extension build`, `Frontend production build`).
4. Chrome MV3 extension package SHA-256 matches `releases/ai-jobpilot-pro-v3.1.0.zip.sha256` (`7053485f510595ebaadd1a41ab9ad3295c268681c6cb44762068ec8a12aae549`).
5. Verified PostgreSQL backup/snapshot taken cleanly before running migrations.

---

## 2. Backend Environment & Secret Requirements (Render Docker)
- **Dockerfile:** `backend/Dockerfile` (`ENVIRONMENT=production`, non-root `appuser`, `CMD` runs `alembic -c /app/alembic.ini upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --timeout-keep-alive 30`, 1 worker for 512 MB plan; scale instance memory/plan before increasing workers).
- **Mandatory Secrets (set in Render Dashboard, never printed or committed):**
  - `ENVIRONMENT=production`
  - `CREATE_ALL_ON_START=false`
  - `SECRET_KEY` (>= 32 chars, high entropy, unique)
  - `RESUME_ENCRYPTION_KEY` (>= 32 chars, distinct from `SECRET_KEY` and `OAUTH_ENCRYPTION_KEY`)
  - `OAUTH_ENCRYPTION_KEY` (>= 32 chars, distinct from `SECRET_KEY` and `RESUME_ENCRYPTION_KEY`)
  - `RESUME_PREVIOUS_KEYS` / `OAUTH_PREVIOUS_KEYS` (required during key rotation to decrypt older data)
  - `DATABASE_URL` (`postgresql+psycopg2://...` or `postgresql://...` — normalized safely by `session.py`)
  - `BACKEND_CORS_ORIGINS` (exact JSON array of allowed frontend origin(s), never `*`)
  - `REDIS_URL` (set to shared Redis instance URL for multi-worker distributed rate limits/JTI revocation, or `""` to skip local `localhost:6379` probe attempts)
  - `SCHEDULER_TOKEN` (if GitHub Actions `scheduler.yml` is enabled) & `SCHEDULER_ENABLED=false` (recommended on multi-instance web services; use dedicated cron/worker trigger)
  - `EMAIL_VERIFICATION_REQUIRED=true` + SMTP settings (recommended for production)
- **Persistent Storage:** Mount persistent Render disk at `/app/data/artifacts` (or configured `ARTIFACTS_DIR`) so AES-256-GCM `.enc` resume blobs survive deploys and container restarts.
- **Healthcheck Path:** Configure `healthCheckPath: /api/v1/ready` (`503` if PostgreSQL unavailable; `200` when ready).

---

## 3. Deployment Steps (After Approval)
1. **Database Backup:** Run `pg_dump -Fc -h <host> -U <user> -f pre_deploy_<timestamp>.dump <db>` (or take Neon point-in-time branch/snapshot) and verify dump integrity.
2. **Backend Deploy:** Trigger deploy on Render for approved tag/commit. Watch build logs and startup migration output (`upgrade head` → `a1b2c3d4e5f6`).
3. **Backend Smoke:**
   - `GET /api/v1/ready` → `200`, `{"status": "ready", "database": "ok"}`
   - `GET /api/v1/version` → matches target commit SHA
4. **Frontend Deploy (`job-auto-fill-frontend` or approved target; NEVER `jobpilot-pro.vercel.app`):**
   - Verify `NEXT_PUBLIC_API_URL` points to exact HTTPS backend origin (no trailing `/api/v1`, no localhost).
   - Deploy approved commit and confirm CSP `connect-src` header + security headers + synthetic end-to-end login/job/resume flow.
5. **Post-Deploy Monitoring:** Watch 5xx logs (`request_id` correlation in `main.py`), DB connection errors, and AI provider latency.
