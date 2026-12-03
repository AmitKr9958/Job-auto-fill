# SCHEDULER ACCEPTANCE REPORT

Project: JobPilot Pro (AmitKr9958/Job-auto-fill)
Phase: 6 — Complete Scheduler
Date: 2026-12-03

## Objective
Complete the scheduler so that scheduled (recurring) jobs — e.g. daily job
discovery runs — can be scheduled and executed reliably. Verify the workflow
file, cron expression, manual dispatch, authentication, duplicate-run
prevention, failure handling, logs, and database persistence.

## Current state
NOT STARTED — no scheduler workflow file exists.

### Evidence
- No `.github/workflows/` directory exists in the repository root.
- A repository-wide search for `*scheduler*` (excluding `node_modules`) returns
  no scheduler workflow files.
- Existing CI config files (if any) were inspected; none define a scheduler job.

### Blocker
The scheduler cannot be implemented, tested, or deployed because no
`.github/workflows/scheduler.yml` exists. Creating, triggering, and verifying
the scheduler requires this file.

## What the scheduler workflow must contain
- Valid YAML (lint pass).
- Cron expression for the recurring job (e.g. daily job discovery).
- A `workflow_dispatch` trigger for manual runs.
- Authentication secrets for the backend (see `infra/docker-compose.yml` for
  env-var pattern).
- Correct endpoint for the scheduler to call.
- Secret handling (never committed secrets).
- Duplicate-run prevention (e.g. a database `queued` flag / advisory lock).
- Failure handling and retry behaviour (e.g. `retry` on the job step).
- Logs (the job writes a scheduler run summary to the DB).
- Database persistence (job run records stored in the database).

## How to proceed (exact user actions)
1. Create `.github/workflows/scheduler.yml` (template below) on the
   `feature/production-hardening` branch.
2. Commit and push normally (never force-push).
3. Trigger a manual workflow run (`Actions` → `Scheduler run` → `Run workflow`).
4. Verify actual completion and backend effects (DB rows in a `scheduler_runs`
   or similar job-run table).
5. Confirm cron + manual dispatch, duplicate-run prevention, and logs.

## Template (to be created by the user)
```yaml
name: Scheduler
on:
  schedule:
    - cron: "0 0 * * *"   # daily
  workflow_dispatch:

permissions:
  contents: read
  actions: read

jobs:
  run-scheduler:
    runs-on: ubuntu-latest
    env:
      DATABASE_URL: ${{ secrets.DATABASE_URL }}
      # Any bearer tokens / API keys required by the scheduler job.
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
      - run: pip install -r backend/requirements.txt
      - run: |
          python backend/app/services/scheduler.py
        env:
          # no secrets logged anywhere
      - uses: actions/upload-artifact@v4
        with:
          name: scheduler-logs
          path: scheduler.log
```

## Verdict
BLOCKED — no `.github/workflows/scheduler.yml` exists. The scheduler phase is
not started and cannot pass until the workflow file is authored, committed, and
a manual run is triggered and verified.

## Artifacts
- `infra/docker-compose.yml` — existing env-var / secret pattern reference.
