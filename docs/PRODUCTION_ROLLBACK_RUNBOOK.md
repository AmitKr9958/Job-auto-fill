# JobPilot Pro — Production Rollback Runbook

## 1. Rollback Strategy
Roll back the **smallest broken layer** first (Frontend → Backend → Database). Never overwrite encryption keys (`RESUME_ENCRYPTION_KEY`, `OAUTH_ENCRYPTION_KEY`) or downgrade PostgreSQL blindly past `f4b8d2e6c910`.

| Failure Signal | Target Layer | Immediate Action |
|---|---|---|
| Blank/broken UI, bad API URL, CSP error | **Vercel Frontend** | Trigger **Instant Rollback** in Vercel Dashboard for `job-auto-fill-frontend` (never touch `jobpilot-pro.vercel.app`) |
| `5xx` errors, `/api/v1/ready` `503`, startup crash | **Render Backend** | Roll back to previous known-good deploy in Render Dashboard |
| Schema corruption, migration failure | **PostgreSQL** | Restore pre-deploy `pg_dump` / Neon PITR branch; avoid destructive `downgrade` |

---

## 2. Layer Procedures

### Frontend (Vercel)
1. Open Vercel project `job-auto-fill-frontend` → **Deployments**.
2. Select previous `READY` deployment → **Instant Rollback**.
3. Verify `NEXT_PUBLIC_API_URL` matches active backend origin and test `/login` + authenticated API connectivity.

### Backend (Render)
1. Capture failing Render deploy ID, `/api/v1/version` SHA, and `request_id` error logs first.
2. In Render Dashboard → `srv-dc9ea4rm8hqs7394h6gg` → **Deploys**, roll back to previous green deploy.
3. Preserve all existing `SECRET_KEY`, `RESUME_ENCRYPTION_KEY`, `OAUTH_ENCRYPTION_KEY`, and `DATABASE_URL` values.
4. Confirm `GET /api/v1/ready` returns `200` and `/api/v1/version` shows the restored commit.

### Database (PostgreSQL / Neon)
- Revision `a1b2c3d4e5f6` cleanly supports `alembic downgrade f4b8d2e6c910` (removing newly added scheduler/Jobright tables while leaving existing tables intact, EXCEPT note `a1b2c3d4e5f6` downgrade does not shrink `user_integrations` column length `4096` back to `2048`).
- Revision `f4b8d2e6c910` **refuses downgrade** (`RuntimeError`) to prevent losing per-user `saved_jobs`. Always use **forward-fix migrations** or **PITR / `pg_restore` to a clean database**.
- Never overwrite `RESUME_ENCRYPTION_KEY` or `OAUTH_ENCRYPTION_KEY`; move rotated keys to `RESUME_PREVIOUS_KEYS` / `OAUTH_PREVIOUS_KEYS`.
