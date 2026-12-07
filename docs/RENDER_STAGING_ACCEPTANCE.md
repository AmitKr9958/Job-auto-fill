# JobPilot Pro — Render Staging Recovery & Acceptance Status

**Target Service:** `srv-dc9ea4rm8hqs7394h6gg`  
**Staging URL:** `https://jobpilot-pro-api-staging.onrender.com`  
**Blueprint / Container:** [render.yaml](file:///C:/Users/amitk/jobpilot-pro/render.yaml), [backend/Dockerfile](file:///C:/Users/amitk/jobpilot-pro/backend/Dockerfile)  
**Verdict:** **BLOCKED (Staging API Unreachable / No Render Access)**

---

## 1. Observed Live Probe & Tooling Diagnosis
- **DNS & TLS Probes (`2026-12-06` & `2026-12-07`):**
  - `jobpilot-pro-api-staging.onrender.com` resolved to `216.24.57.16` and `216.24.57.18` (port `443`).
  - Verbose `curl.exe -v` connected over TLS (`ALPN: server accepted http/1.1`), sent `GET /api/v1/health HTTP/1.1`, and hung receiving **`0` bytes** across `20s`, `25s`, `65s`, and `110s` timeouts (`curl exit 28` reproduced before and after code changes, including on `2026-12-07` in `task-2212`).
  - Historical pre-push baseline (`2026-12-05T17:44:05Z`) had previously responded on commit `ea9eae97dd06ca7c24418f91d9de07494e1023a5`.
- **Execution Environment Access Constraint:** `RENDER_API_KEY`, `render` CLI, and Render MCP integrations are not present in this environment, so live Render service logs, suspend state, deploy events, persistent disk attachments, and live dashboard environment variables could not be inspected or mutated.

---

## 2. Repository-Side Render Root Causes Diagnosed & Fixed
1. **Dynamic `$PORT` & Keepalive ([backend/Dockerfile](file:///C:/Users/amitk/jobpilot-pro/backend/Dockerfile)):** Updated `CMD` from hardcoded `--port 8000` to `--port ${PORT:-8000} --timeout-keep-alive 30`, ensuring compatibility whether Render binds port `10000` (`PORT` env var) or `8000`.
2. **Standard `postgresql://` DSN Crash Fixed ([session.py](file:///C:/Users/amitk/jobpilot-pro/backend/app/db/session.py), [env.py](file:///C:/Users/amitk/jobpilot-pro/backend/app/db/migrations/env.py)):** Normalized bare `postgresql://` DSNs to `postgresql+psycopg2://` before creating engines (eliminating `ModuleNotFoundError: No module named 'psycopg'` on startup), added PostgreSQL `connect_timeout=10`, and verified `url = get_url()` in `env.py:run_migrations_online()`.
3. **Database Readiness Separation ([render.yaml](file:///C:/Users/amitk/jobpilot-pro/render.yaml), [health_router.py](file:///C:/Users/amitk/jobpilot-pro/backend/app/api/health_router.py)):** Added `GET /api/v1/ready` returning HTTP `503` when PostgreSQL fails (keeping `GET /api/v1/health` HTTP `200` liveness) and updated `render.yaml` `healthCheckPath: /api/v1/ready`.
4. **Ephemeral Container Disk Risk Documented:** `render.yaml` (`plan: free`) has no `disk:` attached at `/app/data/artifacts`. Uploaded `.enc` resumes are lost across restarts/redeploys unless a persistent Render disk is mounted or object storage is configured.

---

## 3. Exact Operator Steps to Recover & Verify Staging
1. Open the Render Dashboard for service **`srv-dc9ea4rm8hqs7394h6gg`** and inspect **Events**, **Logs**, and **Settings** to confirm service status (suspended, failed boot, or unhealthy deploy) and branch (`feature/production-hardening`).
2. Verify **Environment Variables** without overwriting existing encryption keys blindly (preserve older `RESUME_ENCRYPTION_KEY` / `OAUTH_ENCRYPTION_KEY` in `*_PREVIOUS_KEYS` if rotating):
   - `ENVIRONMENT=production`
   - `CREATE_ALL_ON_START=false`
   - `SECRET_KEY` (`>= 32` chars, distinct, strong random)
   - `RESUME_ENCRYPTION_KEY` (`>= 32` chars, distinct from `SECRET_KEY` and `OAUTH_ENCRYPTION_KEY`)
   - `OAUTH_ENCRYPTION_KEY` (`>= 32` chars, distinct from `SECRET_KEY` and `RESUME_ENCRYPTION_KEY`)
   - `DATABASE_URL` (PostgreSQL staging URL; verify Alembic at `a1b2c3d4e5f6`)
   - `BACKEND_CORS_ORIGINS` (exact JSON array matching `job-auto-fill-frontend` preview URL)
   - `REDIS_URL=""` (or valid Redis URL if provisioned)
3. Check **Disks**: mount a persistent disk at `/app/data/artifacts` if durability across deploys is required.
4. Trigger **Manual Deploy → Deploy latest commit** from `feature/production-hardening`.
5. Confirm live health, readiness, version, and E2E flow:
   - `GET https://jobpilot-pro-api-staging.onrender.com/api/v1/ready` → HTTP `200`, `database: "ok"`
   - `GET https://jobpilot-pro-api-staging.onrender.com/api/v1/version` → matches pushed commit SHA on `feature/production-hardening`
   - Run full synthetic registration/login/resume/jobs/applications E2E against the latest Vercel preview URL.
