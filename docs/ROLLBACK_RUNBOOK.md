# JobPilot Pro — Rollback Runbook

**Scope:** Roll back the staging (or, only with explicit approval, production) application or database to the previous known-good state. Do not use this runbook as permission to modify production without approval.

**Principles**

- Roll back the smallest layer that fixes the problem: frontend, backend, or database.
- Prefer a redeploy of the previous known-good application over a database downgrade.
- The `a1b2c3d4e5f6_security_scheduler_and_jobright_tables` revision downgrades cleanly back to `f4b8d2e6c910`. However, the `f4b8d2e6c910_fix_saved_job_uniqueness` migration is intentionally **not downgradeable**: restoring global uniqueness on `saved_jobs.job_id` would drop per-user bookmarks. Use a forward-fix or a verified restore, never a blind downgrade past `f4b8d2e6c910`.
- Preserve logs, deploy IDs, request IDs, and the current schema before changing anything.
- Never run destructive migrations or restores against production without explicit approval and a verified backup.

---

## 1. Decide the rollback layer

| Symptom | Likely layer | Action |
|---|---|---|
| Backend health/version fails, crashes, or returns 5xx | Backend | Roll back the backend deploy; keep the frontend if it is compatible |
| Frontend blank/broken, wrong API URL, console errors | Frontend | Roll back the frontend deploy; verify the API URL/CORS |
| Health fails after a migration, schema errors, data inconsistency | Database + app | Stop writes; take a backup/snapshot; forward-fix or restore per §4 |
| Both | Both | Roll back the frontend first (quick), then the backend; then the DB if needed |
| Security incident/leak | Any | Isolate/rotate secrets, preserve evidence, follow the security incident plan; do not blindly roll back over evidence |

Record: timestamp, symptom, deploy IDs/commits, recent changes, migration revision, backup location, decision, owner.

---

## 2. Application rollback (frontend/backend)

### 2.1 Render backend

1. Note the current deploy ID/commit and the previous known-good deploy/commit.
2. In the Render dashboard, roll back to the previous successful deploy (or redeploy the previous Git commit/artifact).
3. Keep the same environment variables/Database URL unless the rollback requires a config fix; do not silently change secrets.
4. Verify:

```bash
curl -fsS https://<staging-backend>/api/v1/health
curl -fsS https://<staging-backend>/api/v1/version
```

Expect `database: ok` (or a truthful degraded status) and the previous commit/environment. If the version still shows the bad commit, the rollback did not take effect; redeploy the previous artifact and check the build/start command.

5. Run the API smoke: health/version, login with a disposable test account, jobs list, applications list, resume/settings. Do not submit a real application.

### 2.2 Vercel frontend

1. In the Vercel dashboard, use **Instant Rollback** to the previous known-good deployment (or redeploy the previous commit).
2. Confirm the frontend's `NEXT_PUBLIC_API_URL` still points at the intended backend. A frontend rollback that points at a new/old backend can cause CORS/auth mismatches; verify the pair.
3. Open the staging URL in a fresh Chrome profile; sign in, load `/overview`, `/jobs`, `/applications`, `/resume`, `/settings`; check the console and network.
4. Verify deep links/refresh and that the app is not stuck on "Checking your session…".

### 2.3 Mixed versions

If the frontend and backend are from different releases, check the API contracts (schemas, auth, endpoints) before considering the pair compatible. If they are incompatible, roll back both to a known-good pair, or forward-fix the backend. Do not leave a mixed pair in place.

---

## 3. Database rollback — preferred forward-fix

1. Stop the app/writer (maintenance mode if available) to avoid new writes during the fix.
2. Inspect the current revision and pending migrations:

```bash
alembic -c backend/alembic.ini current
alembic -c backend/alembic.ini heads
alembic -c backend/alembic.ini history --verbose
```

3. If the bad change is a recent, forward-fixable migration, write a new forward migration that corrects the data/schema, test it on a staging copy/branch, and apply it. Prefer this over downgrade.
4. If the target is `a1b2c3d4e5f6_security_scheduler_and_jobright_tables`, `alembic -c backend/alembic.ini downgrade f4b8d2e6c910` succeeds cleanly in testing, though preserving newly added tables via forward-fix is preferred. For `f4b8d2e6c910_fix_saved_job_uniqueness`, do **not** run `downgrade -1` to "undo" it. Restore a backup/branch or write a forward migration that preserves per-user bookmarks. Restore only with explicit approval.
5. For a restore:
   - Use a staging branch or a point-in-time restore window; never restore production over production without approval.
   - Take a fresh backup of the current state first if any data must be preserved.
   - Restore the verified backup to a new target/branch, verify the schema/revision and row counts, then point the app to it (or promote the branch) only with approval.
   - Re-run the migration/head check and a read/write smoke.
6. Re-enable writers only after the verification passes; monitor errors/latency.

### 3.1 Restore verification checklist

- [ ] `alembic current` = the expected revision (head or the known-good revision).
- [ ] Required tables/indexes/constraints exist; the app starts and health reports the database ok (or a truthful status).
- [ ] Row counts/key records match the backup or the expected state; no duplicate/unexpected applications.
- [ ] Login/signup, jobs, applications, resume, and settings smoke pass.
- [ ] No data loss of records the business depends on; document any intentional loss.
- [ ] The app is pointed at the restored target and CORS/env are correct.
- [ ] A post-incident note records the restore time, target, and verification.

---

## 4. Verification after rollback

- [ ] Health/version endpoints return the expected previous commit/environment.
- [ ] Fresh-profile signup/login/logout works; existing sessions behave as expected.
- [ ] Job discovery returns real records with source links; no fabricated jobs.
- [ ] Application create/status/update persists after refresh/re-login; cross-user access denied.
- [ ] Profile save, resume upload/parse (if applicable), and AI settings work.
- [ ] Cover-letter generation completes (allow several minutes on CPU) with correct salutation/profile facts/placeholders.
- [ ] Console clean; no wrong API URLs; no secrets in the bundle.
- [ ] Extension loads/autofills a fixture without submitting.
- [ ] Mobile/desktop smoke passes.

If any check fails, do not redeploy the same change; investigate the root cause and re-run the full suite. If the rollback itself fails, escalate with the logs/deploy IDs and consider the next safe layer (restore/branch/incident).

---

## 5. Communication and records

- Record the incident timeline, the rollback decision, the deploy/DB IDs, the verification results, and any data impact.
- Notify the affected users/stakeholders per the agreed process; do not send external communications on the user's behalf without approval.
- After stabilization, write a forward-fix corrective action and a regression test; re-run the full backend/Postgres/build/extension checks before the next deploy.
- Keep the backup/restore artifact and the runbook updated with the actual commands used.