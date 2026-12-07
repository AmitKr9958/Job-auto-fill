# JobPilot Pro — Staging Environment

**Status:** Render staging (`srv-dc9ea4rm8hqs7394h6gg`) is **BLOCKED / UNREACHABLE** (`https://jobpilot-pro-api-staging.onrender.com/api/v1/ready` times out over TLS returning `0` bytes / `CURL_EXIT=28`; pre-push commit `ea9eae97dd06ca7c24418f91d9de07494e1023a5` had previously responded on 2026-12-05). Vercel staging preview project `job-auto-fill-frontend` (`prj_8yqrIgiaoXmZelayiblX5VZ0j2sH`) is linked and configured with `NEXT_PUBLIC_API_URL=https://jobpilot-pro-api-staging.onrender.com` for `feature/production-hardening` (`jobpilot-pro.vercel.app` untouched).

**Before redeploying `feature/production-hardening` to Render:** Add `RESUME_ENCRYPTION_KEY` and `OAUTH_ENCRYPTION_KEY` (>= 32 chars each, distinct from `SECRET_KEY`) in the Render Environment Variables dashboard (also declared in `render.yaml`), because `ENVIRONMENT=production` fails closed when either key is missing.

> Do not invent a deployment URL. Until a staging URL is confirmed, use the local build at `http://127.0.0.1:3000` (backend `http://127.0.0.1:8000`) or provide the real staging URL.

---

## 1. Target architecture

```
Chrome / Vercel staging frontend
        │  HTTPS, NEXT_PUBLIC_API_URL
        ▼
Render staging backend (FastAPI, uvicorn)
        │  SQLAlchemy / psycopg2
        ▼
Neon staging database (branch, not production)
        │
        ├── local Ollama (user's Windows PC, 127.0.0.1:11434)
        │      └── optional Companion on 127.0.0.1:11435
        │            (only reachable from the user's machine / extension)
        └── optional hosted free provider (explicit opt-in only)
```

Key rule: a Render container **cannot** reach the user's home computer at `127.0.0.1:11434`. The backend may use a hosted provider only if the user explicitly configures one; otherwise the local Ollama/Companion path is a desktop/extension feature. The frontend must never send resume text to a hosted provider without explicit consent.

---

## 2. Current/infrastructure references (historical — verify before use)

| Item | Reference | Status |
|---|---|---|
| Render staging service ID | `srv-dc9ea4rm8hqs7394h6gg` | Historical; verify in the Render dashboard |
| Render workspace | `tea-daaqqie7bikc73flqap0` | Historical; verify |
| Render host | `jobpilot-pro-api-staging.onrender.com` | **BLOCKED** (TLS connects, `0` bytes / `CURL_EXIT=28` on 2026-12-06/07; dashboard access needed to inspect logs, sync `feature/production-hardening`, and confirm keys) |
| Neon project | `winter-night-83891124` | Historical; verify the staging branch exists |
| Vercel app `jobpilot-pro.vercel.app` | — | **Not this application** (307 redirect); do not overwrite |
| Branch | `feature/production-hardening` | Local and remote (`94c348f` at audit start) |

Never point production domains, production Neon, or production environment variables at a new deployment without explicit approval.

---

## 3. Staging backend (Render) — required configuration

### 3.1 Service settings

| Setting | Value |
|---|---|
| Service type | Docker (`render.yaml`: `dockerfilePath: ./backend/Dockerfile`, `dockerContext: .`) |
| Entrypoint | `alembic -c /app/alembic.ini upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --timeout-keep-alive 30` |
| Health check | `/api/v1/health` (expect `200`, `database: ok`) |
| Version check | `/api/v1/version` (commit SHA without internal environment/service IDs) |
| Persistent storage caveat | Mount persistent disk at `/app/data/artifacts` if uploaded `.enc` resumes must survive container restarts/redeploys |
| Region/plan | Free/spare tier may sleep (`cold start`); not an always-on SLA |
| CORS | Exact staging frontend origins only (`BACKEND_CORS_ORIGINS` JSON array); no wildcard with credentials |

### 3.2 Environment variables (names; values belong in the secret store)

| Variable | Purpose | Notes |
|---|---|---|
| `DATABASE_URL` | Neon staging connection string | Use the staging branch, not production. Prefer the pooled connection if the provider requires it. |
| `SECRET_KEY` | JWT signing | 64+ random characters; unique per environment; never commit. |
| `RESUME_ENCRYPTION_KEY` | Resume AES-256-GCM at rest | 64-hex / 32-byte base64 / >=32 chars; **must differ from `SECRET_KEY`**. |
| `OAUTH_ENCRYPTION_KEY` | OAuth token AES-256-GCM at rest | 64-hex / 32-byte base64 / >=32 chars; **must differ from `SECRET_KEY`**. |
| `ENVIRONMENT` | Deployment mode | Use the repo's supported staging/production value; the deployed guard rejects wildcard CORS/default short secrets. |
| `CREATE_ALL_ON_START` | Schema creation | `false` on staging; migrations are explicit. |
| `SCHEDULER_ENABLED` | Background scheduler | Enable only if the staging job is wanted; otherwise `false`. |
| `AI_PROVIDER` | Primary AI | `ollama` for local-only, or an explicitly enabled free hosted provider. |
| `AI_BASE_URL` | Provider endpoint | Ollama is not reachable from Render; use a hosted endpoint only with explicit consent. |
| `AI_MODEL` | Model | Must be in `AI_ALLOWED_MODELS`. |
| `AI_ALLOWED_MODELS` | Model allowlist | Exact model names; no paid fallback. |
| `AI_PROXY_ALLOWED_HOSTS` | SSRF allowlist | Exact provider hostnames; no wildcards. |
| `BACKEND_CORS_ORIGINS` | JSON array of frontend origins | The Vercel staging origin; include `http://localhost:3000` only for local dev if needed. |
| `REDIS_URL` | Optional cache/rate-limit store | If used, a staging Redis; otherwise the app reports Redis unavailable as optional. |
| `COMPANION_*` | Local companion | **Do not expose the companion on Render.** It is loopback-only. |

Never commit secrets. Use Render/Neon/Vercel secret managers. Do not paste keys into chat, logs, or the workflow output.

### 3.3 Database (Neon staging branch)

1. Create/verify a **staging branch** of the Neon project. Do not modify the production branch.
2. Confirm the branch host/database and that the connection string uses the staging branch.
3. Inspect migration history: `alembic current`, `alembic heads`, `alembic history --verbose`.
4. Back up/export the staging branch (or create a fresh branch) before migrating.
5. Run `alembic upgrade head` against the staging URL only.
6. Verify `alembic current` = `e3f7a9c1b204` (head) and run the PostgreSQL integration tests against a `*_test`/`*_ci` database, not staging.
7. The `f4b8d2e6c910_fix_saved_job_uniqueness` migration is **not downgradeable** by design; plan a forward-fix if a rollback is needed.

---

## 4. Staging frontend (Vercel) — required configuration

Create a **new** Vercel project for this repository. Do not use or overwrite `jobpilot-pro.vercel.app` (it belongs to another application).

| Setting | Value |
|---|---|
| Root directory | `frontend` |
| Framework | Next.js (auto-detect) |
| Build command | `npm run build` |
| Output | `.next` (default) |
| Install | `npm ci` (locked lockfile) |
| Environment variable | `NEXT_PUBLIC_API_URL=https://<staging-backend-host>` (root origin ONLY — no `/api/v1` suffix, no trailing slash; `api.ts` appends `/api/v1/...`) |
| Node | The repo's supported version (CI uses 22) |
| Deployment | Preview/staging branch first; do not promote to production without approval |

After deploy:

- The built bundle must not contain `localhost:8000` or any secret. Verify with a bundle grep/build log.
- The frontend must call the staging backend, not the local one.
- CORS on the backend must allow the exact Vercel staging origin.
- Deep links/refresh must work (the App Router routes are static/prerendered; client navigation and direct loads were verified locally).

---

## 5. Post-deploy verification (staging acceptance)

Run these in order and record the actual HTTP status/console output:

1. `GET /api/v1/health` → 200, `database: ok` (or a clear, truthful degraded status).
2. `GET /api/v1/version` → the deployed commit/environment (not `unknown` if the platform supplies the commit).
3. Open the staging frontend in a fresh Chrome profile; no console errors.
4. Sign up a disposable account (fake data, `example.com` address); verify the dashboard.
5. Log out and log back in; verify the session.
6. `/jobs`: click **Discover live jobs**; verify real results with source links, then filter/search; verify the count changes and no fabricated records.
7. Open a job, run **Match**; verify the score/explanations and that the job/source link is intact.
8. Save a job; verify it appears in Saved and persists after refresh.
9. `/applications`: create a record (Track) from a real job; change status; verify persistence after logout/login. **Do not submit a real application.**
10. `/resume`: complete a dummy profile, add a skill, save; verify persistence. Upload a small dummy PDF/DOCX if the local parser works; verify it is parsed locally and no hosted provider is used without consent.
11. `/settings`: verify the active provider/model/endpoint, allowlist, "Test real connection", and that no paid provider is selected automatically.
12. Cover letter: generate for a dummy job; allow 3–5 minutes for the first local model call; verify the salutation, profile facts, and that missing details are placeholders rather than inventions.
13. Extension: load the release unpacked, test a fixture/form, confirm fields fill and the extension never clicks submit; confirm the manual "Record submission" gate.
14. Mobile viewport (390×844) and desktop (1366×1000): verify navigation, forms, and no horizontal breakage.
15. Refresh/deep-link each route; verify no blank page and no auth loop.
16. Log out, clear the site data, log in again; verify data persists.

Record actual results in `docs/PRACTICAL_USER_ACCEPTANCE_TEST.md`. A missing/blocked step is **BLOCKED**, not PASS.

---

## 6. Deploy order (safe sequence)

1. Commit/push the verified feature branch; confirm CI green.
2. Create/verify the Neon staging branch and back it up.
3. Apply migrations to staging; verify head.
4. Deploy the backend; verify health/version; run the API smoke.
5. Deploy the frontend preview; point `NEXT_PUBLIC_API_URL` at the staging backend; verify CORS/signup/login.
6. Run the browser acceptance checks; fix forward if needed.
7. Only then share the staging URL for practical testing.
8. Do not promote to production or change production env vars without explicit approval.

---

## 7. Current blocker / exact manual action

- **Render (`srv-dc9ea4rm8hqs7394h6gg`):** After serving pre-push commit `ea9eae97dd06ca7c24418f91d9de07494e1023a5`, `https://jobpilot-pro-api-staging.onrender.com/api/v1/health` timed out with 0 bytes across repeated probes on 2026-12-06 (operator dashboard/API access required). In Render Dashboard for `srv-dc9ea4rm8hqs7394h6gg`, verify `SECRET_KEY`, `RESUME_ENCRYPTION_KEY`, `OAUTH_ENCRYPTION_KEY` (>= 32 chars each, all distinct), `DATABASE_URL` (Neon staging branch), and `BACKEND_CORS_ORIGINS`, inspect deploy/boot logs, sync `feature/production-hardening`, and re-verify `/api/v1/health` + `/api/v1/version`.
- **Vercel:** `jobpilot-pro.vercel.app` is another app. Create a new project with the settings in §4. Do not overwrite the existing app.
- **Access:** if you have dashboard access, complete the deployment manually; if you can provide a safe deploy integration/URL, the remaining work is deployment, not code. Do not paste secrets into this conversation.
- **After deployment:** update `docs/STAGING_ENVIRONMENT.md` with the verified URL/commit and rerun §5. Then run the practical acceptance test and promote only with explicit approval.