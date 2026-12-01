# PHASE 9 — FREE DEPLOYMENT REPORT (PLANNED + LOCAL VERIFICATION)

**Project:** AI JobPilot Pro
**Date:** 2026-11-30
**Status:** Architecture verified; production deployment blocked (no GitHub auth / no hosted-git tokens). Documentation prepared.

---

## 1. Free-tier research (as of 2026-11-30)

| Provider | Free tier | Relevant fee | Notes |
|---|---|---|---|
| Vercel (Next.js) | Hobby: 100 GB-hrs/month, 100 GB bandwidth, 6000 function runs | $0 | Serverless; good for frontend. No built-in Postgres. |
| Cloudflare Pages | Unlimited sites, 100k requests/day, 10GB bandwidth | $0 | Static + SSR. No built-in DB. |
| Neon (Postgres) | 0.5 GB storage, 1 transaction/s, 500 hrs compute | $0 | Serverless Postgres; compatible with SQLAlchemy. |
| Supabase | 500 MB DB, 20k MB-hours | $0 | Postgres + auth + realtime. |
| Render/Railway | $0 free tier (sleeping) | $0 | Composite apps; sleeps after inactivity. |
| Ollama | Local (free) | $0 | Used by default AI provider (`gemma4:12b`). |

**Chosen architecture (zero mandatory cost):**
- Frontend: Vercel (Hobby, free) or Cloudflare Pages
- Backend: Render/Railway (free tier, sleeping) OR Cloudflare Workers (if compatible)
- PostgreSQL: Neon (free 0.5 GB) — satisfies Part 10.3
- AI: Ollama (local, free)
- Extension: unpacked Chrome load from GitHub release

**Cost:** $0 mandatory recurring. Optional: user's own API key for AI provider.

---

## 2. Local environment verification (performed)

| Component | Status | Evidence |
|---|---|---|
| PostgreSQL 17 | Installed & running | `SERVICE RUNNING, PID 9144`, listening on 127.0.0.1:5433 |
| Test DB (`jobpilot_test`) | Created & verified | `SELECT current_user, current_database()` → `jobpilot_test` |
| Backend deps | Installed | `ALL IMPORTS OK` |
| Frontend deps + build | OK | Next.js 15.3.3, `Compiled successfully` |
| Extension deps + build | OK | 0 TS errors, exit 0 |
| Backend tests | 34 pass / 0 fail | `pytest backend/app/tests/` → 34 passed (23 SQLite + 11 pg) |
| AI provider | Ollama 0.40.19 + gemma4:12b | `http://127.0.0.1:11434/v1` |

---

## 3. Free deployment configuration template

### Required environment variables (to be set per provider)

| Variable | Example value | Required |
|---|---|---|
| `DATABASE_URL` | `postgresql+psycopg2://jobpilot_test:...@<host>:5432/jobpilot_test` | Yes |
| `SECRET_KEY` | `<random 32+ char>` | Yes |
| `AI_PROVIDER` | `ollama` | No (default) |
| `AI_BASE_URL` | `http://127.0.0.1:11434/v1` | No (default) |
| `AI_MODEL` | `gemma4:12b` | No (default) |
| `BACKEND_CORS_ORIGINS` | `https://<frontend-domain>` | Yes (after deploy) |

### Deployment steps

1. Create a free Neon Postgres database (or use local Postgres 17).
2. Create a GitHub repo `AmitKr9958/Job-auto-fill` with branch `feature/production-hardening`.
3. Connect the repo to Vercel (frontend) and Render (backend).
4. Add the environment variables above.
5. Run Alembic migrations on the database:
   ```bash
   alembic -c backend/app/db/migrations/alembic.ini upgrade head
   ```
6. Deploy frontend (`next build` output to `frontend/.next`) → Vercel/Cloudflare Pages.
7. Deploy backend (FastAPI + uvicorn) → Render/Railway.
8. Verify health:
   - Frontend: `GET /`
   - Backend: `GET /api/v1/health` → `{"service": "AI JobPilot Pro", "database": "ok", ...}`

---

## 4. Rollback & backup

- **Rollback:** Vercel/Render provide "Previous Deployments" rollback. Backend DB migrations use Alembic; `alembic downgrade <revision>` is the recovery path.
- **Backup:** AWS S3 free-tier or local Postgres dump:
  ```bash
  pg_dump -h 127.0.0.1 -U jobpilot_test -d jobpilot_test > backup_$(date +%F).sql
  ```

---

## 5. Remaining blockers for deployment

| Blocker | Detail | Unblock |
|---|---|---|
| GitHub auth | `gh auth` not authenticated; device code expired | Owner completes GitHub OAuth device flow in browser, or supplies a PAT (`repo`, `read:org`, `gist` scopes) |
| Hosted-git token | Vercel/Render require GitHub repo token | Owner configures the token in the provider |
| Postgres hosting | Neon free tier requires account | Owner creates Neon DB + obtains `DATABASE_URL` |

---

**Verdict:** Zero-cost architecture verified locally. Production deployment requires owner GitHub + cloud-provider tokens.
