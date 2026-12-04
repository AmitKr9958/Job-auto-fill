# Deployment

## Current, verified infrastructure

| Item | Value | Status |
|---|---|---|
| GitHub | `AmitKr9958/Job-auto-fill` | verified public repository |
| Active branch | `feature/production-hardening` | verified |
| Backend staging | `https://jobpilot-pro-api-staging.onrender.com` | `/api/v1/health` returns 200 + `database: ok` |
| Render service | `srv-dc9ea4rm8hqs7394h6gg` (workspace `tea-daaqqie7bikc73flqap0`) | identifier supplied by owner; not verified via API (no token) |
| Neon project | `winter-night-83891124` (`jobpilot-pro-production`) | identifier supplied; not verified via API (no token) |
| Vercel team | `team_8FwZlJizSj5Nt1XjVsKGOncY` | identifier supplied; no authenticated Vercel CLI/project link |
| Frontend | `jobpilot-pro.vercel.app` | **different application**; not this repository. Do not use. |

## Backend (Render)

`render.yaml` is the blueprint. It uses Docker, `./backend/Dockerfile`, context
`.`, health path `/api/v1/health`, and `autoDeploy: true`.

Required environment (values are set in Render, never in git):

```text
ENVIRONMENT=production
CREATE_ALL_ON_START=false
DATABASE_URL=<Neon connection string>
SECRET_KEY=<generated 32+ character secret>
BACKEND_CORS_ORIGINS=["https://<exact-frontend-origin>"]
AI_PROVIDER=ollama
AI_BASE_URL=<a reachable provider URL; NOT 127.0.0.1 from Render>
AI_MODEL=qwen2.5:3b
AI_TIMEOUT_SECONDS=300
AI_ALLOWED_MODELS=qwen2.5:3b
AI_PROXY_ALLOWED_HOSTS=127.0.0.1,localhost,::1
SCHEDULER_ENABLED=false
SCHEDULER_TOKEN=<set only if the scheduler is enabled>
```

A Render container’s `127.0.0.1` is the container itself. Local Ollama cannot be
reached from Render without a separately secured tunnel or a hosted provider.

Startup command (Dockerfile):

```sh
alembic -c /app/alembic.ini upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Deploy staging by pushing the feature branch (authorized). Then verify:

```powershell
Invoke-RestMethod https://jobpilot-pro-api-staging.onrender.com/api/v1/health
Invoke-RestMethod https://jobpilot-pro-api-staging.onrender.com/api/v1/version
```

`/api/v1/version` includes the deployed `RENDER_GIT_COMMIT`; compare it with
`git rev-parse HEAD`. A 200 from `/` is not proof of the app; the old service
returned a generic “server is up” message. Use the versioned health route.

## Frontend (Vercel)

This repository does **not** yet have a verified Vercel project. The existing
`jobpilot-pro.vercel.app` is a different app and must not be presented as this
build.

If the Vercel project exists:

1. Open the team `team_8FwZlJizSj5Nt1XjVsKGOncY`.
2. Import `AmitKr9958/Job-auto-fill`.
3. Framework preset: Next.js.
4. Root directory: `frontend`.
5. Build command: `npm run build`.
6. Install command: `npm ci`.
7. Node.js: 22.x.
8. Environment: `NEXT_PUBLIC_API_URL=https://jobpilot-pro-api-staging.onrender.com`.
9. Deploy a preview first.
10. Add the preview/production origin to Render’s `BACKEND_CORS_ORIGINS` and
    redeploy the backend.
11. Verify `/login`, `/overview`, network requests, console, and static assets.
12. Promote to production only after owner approval.

Do not put backend secrets in `NEXT_PUBLIC_*` variables. Only the API URL is
public.

## Database (Neon)

Before any production migration:

1. Confirm the target branch/database is staging and not production.
2. Record the current Alembic revision.
3. Take a Neon branch or `pg_dump` backup.
4. Review the SQL in the three hardening revisions.
5. Run `alembic upgrade head` on staging.
6. Verify registration, profile, resume upload, match and application flows.
7. Obtain owner approval before production.

Revisions added in this hardening pass:

- `9f2c1a7d4b60` — scheduled_jobs, education_match, match uniqueness/indexes.
- `b7e4d2c901af` — add missing `created_at`/`updated_at` to 30 legacy tables.
- `c8e1f3a2d7b9` — replace legacy unique `job_match_scores.job_id` index.
- `d9a3c4e5f601` — replace legacy unique `applications.job_id` index with the
  `(user_id, job_id)` unique index.

The timestamp reconciliation and index corrections are additive to data. The
downgrades intentionally refuse to run because they would delete per-user rows.

## Cost

- Render Free web service: sleeps when idle; 512 MB; not an always-on SLA.
- Neon Free: storage/branch limits; verify current plan in dashboard.
- Vercel Hobby: personal/non-commercial constraints; verify before commercial
  use.
- Ollama: local, no API charge.
- No paid AI provider or paid resource is enabled by this work.

## Blockers that require owner action

- Vercel project creation/authorization (or a `VERCEL_TOKEN` in a secure
  dashboard, never chat).
- Render API token or dashboard confirmation of the service’s branch/auto-deploy
  settings (if the pushed commit does not appear in `/api/v1/version`).
- Neon OAuth/token for project inspection and backup verification.
- Explicit approval before production promotion.
