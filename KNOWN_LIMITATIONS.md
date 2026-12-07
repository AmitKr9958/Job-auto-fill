# KNOWN LIMITATIONS — JobPilot Pro

**Updated:** 2026-12-07 (IST) · **Branch:** `feature/production-hardening`

---

## P0 / Cloud Release Blockers

1. **Render Staging Backend Unreachable (`srv-dc9ea4rm8hqs7394h6gg`):**
   - Live probes to `https://jobpilot-pro-api-staging.onrender.com/api/v1/health`, `/api/v1/ready`, and `/api/v1/version` all timed out (`HTTP 000`, `curl exit 28`, `0` bytes received).
   - Because Render API keys, CLI, and dashboard access are unavailable in this execution environment, restoring the service, confirming environment variables (`SECRET_KEY`, `RESUME_ENCRYPTION_KEY`, `OAUTH_ENCRYPTION_KEY`, `DATABASE_URL`, `BACKEND_CORS_ORIGINS`), running `alembic upgrade head` (`e3f7a9c1b204`), and running live Vercel -> Render E2E requires dashboard operator action.

## P1 / Architectural & Operational Considerations

2. **Redis Not Running Locally (In-Process Fallback Active):**
   - Local tests exercise the in-process fixed-window rate limiter fallback and database-backed `revoked_tokens` + `User.token_version` revocation. Multi-worker cloud production deployments should provision `REDIS_URL` for shared distributed throttling and lock coordination.
3. **Ephemeral Container Filesystem for Encrypted Resumes (`ARTIFACTS_DIR`):**
   - `backend/Dockerfile` writes encrypted `.enc` resume blobs to `/app/data/artifacts`. On ephemeral containers (such as Render Free tier), restarts or redeploys wipe local disk unless a persistent volume is mounted or external object storage is configured.
4. **Vercel Preview SSO Protection (`job-auto-fill-frontend`):**
   - `job-auto-fill-frontend` has Vercel team SSO enabled (`all_except_custom_domains`), requiring authenticated team access when testing preview deployments directly. (`jobpilot-pro.vercel.app` is a separate unrelated app and remains untouched.)
5. **Chrome Extension Screening AI Acceptance Gate (`1 BLOCKED` in CDP Suite):**
   - In `apps/extension/tests/playwright-functional.mjs`, 19/20 Chrome CDP checks pass deterministically while check #18 (`Screening answer generation + insertion path`) remains `BLOCKED` without an active authenticated AI backend session (`JOBPILOT_AI_TEST_ENABLED=true` + valid session token in AI Settings).
6. **CPU-Only Local Ollama Cold-Start Latency:**
   - Local Ollama (`qwen3.5:0.8b` verified via `RUN_AI_LIVE=1` in `149.48s`) and larger models experience multi-minute cold starts on CPU-only hosts. Cloud backend containers also cannot directly reach a user's `127.0.0.1:11434` Ollama daemon without a local Companion bridge or cloud model provider.

## P2 / Scope & Coverage Boundaries

7. **ATS Portal Coverage & Extension Permissions:**
   - Chrome MV3 universal autofill and multi-step form detection are verified against synthetic DOM fixtures (`unit.mjs` `9/9`, `unit-universal-engine.mjs` `6/6`, `run-chrome-cdp.mjs` `19/20`) rather than live third-party vendor portals with anti-bot protections. `<all_urls>` host permission is required solely to detect arbitrary career pages; form submission always requires manual user action.
8. **Preserved Local Untracked Artifacts & Docker Compose:**
   - Pre-existing untracked helper files (`scripts/qa_*`, `scripts/route_diff.py`, `tmp/*`) remain preserved untouched outside Git. `infra/docker-compose.yml` was not rebuilt in this release cycle (focus was direct PostgreSQL 17, Vercel preview, and Render staging targets).
