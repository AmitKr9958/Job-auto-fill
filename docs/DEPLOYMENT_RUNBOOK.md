# JobPilot Pro — Deployment Runbook

**Scope:** Safe deployment of the `feature/production-hardening` release candidate to a **staging** environment. Production promotion and production environment changes require explicit approval.

**Golden rules**

1. Never deploy when mandatory checks fail.
2. Never run a destructive migration against a non-disposable database.
3. Never expose secrets in logs, reports, or workflow output.
4. Never point production domains at a new deployment without approval.
5. Prefer forward-fix migrations; the saved-jobs uniqueness migration is not downgradeable.
6. Keep staging and production databases/variables separate.

---

## 1. Pre-deploy checklist

- [ ] Working tree reviewed; no secrets, junk, or user files discarded. `git status` reviewed.
- [ ] On `feature/production-hardening`; commit verified changes; push triggered.
- [ ] Backend full suite green: `128 passed, 4 skipped` (or the current baseline).
- [ ] PostgreSQL integration green: `11 passed` against a `*_test`/`*_ci` database.
- [ ] Migration smoke: `alembic upgrade head` succeeds; `alembic current` = head.
- [ ] Frontend `tsc --noEmit` and `npm run build` pass.
- [ ] Extension build and package checks pass; release ZIP/SHA-256 recorded.
- [ ] Target database confirmed **staging** (Neon staging branch or disposable `*_test`/`*_ci`). Never production without approval.
- [ ] Migration history inspected: `alembic current`, `alembic heads`, `alembic history --verbose`.
- [ ] Staging backup/export taken (or a fresh staging branch created).
- [ ] Environment variables reviewed: strong `SECRET_KEY`, distinct `RESUME_ENCRYPTION_KEY` & `OAUTH_ENCRYPTION_KEY`, staging `DATABASE_URL`, exact CORS origins, AI provider/model/allowlist, no wildcard CORS, no paid fallback.
- [ ] CI workflows green on the commit (backend, migration, frontend, extension, audits) — if the platform can run them.
- [ ] Rollback target identified: previous known-good backend deploy/commit and frontend deployment, plus a DB restore point.

If any box fails, stop. Fix forward or roll back; do not "deploy and see".

---

## 2. Database migration (staging only)

```bash
# Use the staging DATABASE_URL in the environment, never the production URL.
alembic -c backend/alembic.ini current
alembic -c backend/alembic.ini heads
alembic -c backend/alembic.ini upgrade head
alembic -c backend/alembic.ini current   # expect the head revision
```

- Run from a machine/CI that can reach the staging database.
- Take a backup/export first; for Neon, use a staging branch or a point-in-time restore window.
- The `f4b8d2e6c910_fix_saved_job_uniqueness` migration raises on `downgrade -1` because restoring global uniqueness would drop per-user bookmarks. Do not attempt downgrade as a rollback; use a forward-fix or a verified restore.
- After migration, run the app's own health check and a small read/write smoke. Do not run the destructive test suite against staging.

---

## 3. Backend deployment (Render)

1. Confirm the service deploys via `render.yaml` (`runtime: docker`, `dockerfilePath: ./backend/Dockerfile`, `dockerContext: .`) on branch `feature/production-hardening`.
2. Verify container entrypoint runs `alembic -c /app/alembic.ini upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port 8000` (render healthcheck `/api/v1/health`) and mount persistent storage at `/app/data/artifacts` if uploaded resumes must survive container restarts.
3. Set the staging environment variables from the secret store (see `STAGING_ENVIRONMENT.md` §3). Do not use defaults in deployed mode (`ENVIRONMENT=production` fails closed without strong distinct `SECRET_KEY`, `RESUME_ENCRYPTION_KEY`, and `OAUTH_ENCRYPTION_KEY`).
4. Trigger deploy / Blueprint sync and watch build, Alembic migration, and uvicorn startup logs for errors.
6. Verify:

```bash
curl -fsS https://<staging-backend>/api/v1/health
curl -fsS https://<staging-backend>/api/v1/version
```

Expect `database: ok` (or a truthful degraded status) and the deployed commit/environment. If health fails, roll back the backend deploy (§5) before touching the frontend.

7. Run the API smoke (health, version, login with a disposable test account, jobs list, applications list, resume/settings). Do not submit a real application.

---

## 4. Frontend deployment (Vercel)

1. Create/use the **staging** Vercel project; do not use the existing `jobpilot-pro.vercel.app` (another application).
2. Root directory `frontend`, build `npm run build`, install `npm ci`.
3. Set `NEXT_PUBLIC_API_URL=https://<staging-backend>` (root origin, e.g. `https://jobpilot-pro-api-staging.onrender.com`; `next build` aborts if missing or localhost without explicit dev flag).
4. Deploy to a preview/staging branch first. Confirm the build output and that no `localhost`/secret appears in the bundle.
5. Verify the backend CORS allows the exact Vercel staging origin.
6. Open the staging URL in a fresh Chrome profile; sign up a disposable account; verify the dashboard, jobs, match, applications, resume, and settings.
7. Check the browser console for errors and the network for failed API calls. Deep-link/refresh each route.
8. Only after the staging smoke passes, share the URL for practical acceptance. Do not promote to production without approval.

---

## 5. Rollback triggers and execution

Trigger rollback when any of these occur:

- Health/version fails after deploy, or the backend exits/crashes.
- Login/signup, job discovery, application tracking, resume save, or AI settings fail in the staging smoke.
- A migration fails or leaves the schema inconsistent.
- A security incident (unexpected outbound, leaked secret, unauthorized access) is suspected.
- Error rates/latency breach the agreed threshold, or the frontend calls the wrong backend.

See `ROLLBACK_RUNBOOK.md` for the exact procedure. In short:

1. Stop changes; preserve logs and the current deploy ID.
2. Roll back the app to the previous known-good deploy (Render/Vercel rollback or redeploy the previous artifact).
3. For the database, prefer a forward-fix or a verified restore; do not blindly downgrade the non-downgradeable migration.
4. Verify health/version, login, jobs, applications, resume, and the console.
5. Record the incident, root cause, and the corrective commit; re-run the full suite before redeploying.

---

## 6. Post-deploy verification

- [ ] Health/version endpoints return the expected commit/environment.
- [ ] Sign up/login/logout works in a fresh browser profile.
- [ ] Job discovery returns real records with source links; no fabricated jobs.
- [ ] Match score/save/track flow works; data persists after refresh/re-login.
- [ ] Profile save, resume upload/parse (if applicable), and AI settings reflect the real backend.
- [ ] Cover-letter generation completes (allow several minutes on local CPU); no fabricated facts; missing details are placeholders.
- [ ] Cross-user access is denied (test with a second account).
- [ ] No console errors; no `localhost` API calls in the deployed build; no secrets in the bundle.
- [ ] Extension loads and autofills a fixture without submitting.
- [ ] Mobile/desktop layouts usable.

---

## 7. What not to do

- Do not merge to `main`, deploy to production, change production env vars, or point production domains at a new deployment without explicit approval.
- Do not run destructive migrations or `downgrade` against a non-disposable database.
- Do not use a wildcard CORS origin with credentials or a default/short `SECRET_KEY` in deployed mode.
- Do not enable paid AI models or spend money without approval.
- Do not submit real job applications or send emails on the user's behalf.
- Do not publish the Chrome extension publicly without approval.
- Do not suppress a security finding to make a scan pass.