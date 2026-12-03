# Scheduler — Acceptance Report

Date: 2026-12-03
Branch: `feature/production-hardening`

## Status: VERIFIED (locally) / PARTIALLY VERIFIED (end to end)

The scheduler is now a real, authenticated HTTP task endpoint plus an optional
in-process APScheduler. Every claim below is backed by a test that runs in the
normal backend suite (`backend/app/tests/test_scheduler_tasks.py`, 9 tests).

## What exists

| Component | Location | State |
|---|---|---|
| Workflow | `.github/workflows/scheduler.yml` | Valid YAML; cron `0 */6 * * *`; `workflow_dispatch`; `concurrency` group `scheduled-jobs` for duplicate-run prevention |
| Task endpoint | `backend/app/api/tasks_router.py` → `POST /api/v1/tasks/run` | Registered; bearer-authenticated; task allowlist |
| Auth config | `backend/app/config.py` → `SCHEDULER_TOKEN`, `SCHEDULER_ENABLED` | Empty token ⇒ endpoint returns 503 (fail closed) |
| Task services | `backend/app/services/system_services.py` | `saved_job_refresh`, `job_cleanup_expired`, `job_score_boost`, `job_alert_digest` |
| In-process scheduler | `backend/app/services/scheduler.py` | `start_scheduler()` called from the app lifespan **only** when `SCHEDULER_ENABLED=true` |

## Verified by test

- `POST /api/v1/tasks/run` is present in the app's OpenAPI paths.
- No token / wrong token / non-bearer scheme → **401**.
- Unset `SCHEDULER_TOKEN` → **503** (endpoint refuses every caller).
- Unknown `task_type` and unexpected body fields → **422**.
- `cleanup_expired_jobs` marks a 30-day-stale job `job_status="expired"` and
  reports `affected >= 1`.
- `send_job_alerts` creates exactly **one** digest notification per user per day;
  a second run creates none (idempotent, so retries cannot spam users).
- Workflow YAML parses; cron, matrix and concurrency keys verified programmatically.

## Previously broken (now fixed)

1. The workflow POSTed to `secrets.RENDER_WEBHOOK_URL` with `task_type`, but **no
   such endpoint existed** — the URL was also used as the bearer token.
2. `job_cleanup_expired` / `saved_job_refresh` / `job_score_boost` referenced
   columns that no longer exist on the models (`Job.user_id`, `Job.is_active`,
   `SavedJob.is_active`, `SavedJob.auto_refresh`, `models.JobCandidate`). They
   raised on first use and the endpoint swallowed the error, reporting 0 work.
   All three are rewritten against the real schema; `job_score_boost` now
   projects a candidate dict from `UserProfile` + `Skill`.
3. `start_scheduler()` was never called. It is now started from the lifespan,
   gated behind `SCHEDULER_ENABLED`.

## Not verified

- **No real GitHub Actions run.** Triggering `workflow_dispatch` requires an
  authenticated `gh` session and the repository secrets `BACKEND_URL` and
  `SCHEDULER_TOKEN`. The workflow fails fast with an explicit `::error::` when
  either secret is missing, and retries 3× with backoff on 5xx/timeouts.
- No deployed backend URL exists yet, so the curl step has never executed against
  a live host.

## To finish (exact steps)

1. `gh secret set SCHEDULER_TOKEN` (same value as backend env `SCHEDULER_TOKEN`).
2. `gh secret set BACKEND_URL` (e.g. `https://<service>.onrender.com`).
3. `gh workflow run scheduler.yml` then `gh run watch` and confirm three
   successful matrix jobs and `affected` values in the logs.
