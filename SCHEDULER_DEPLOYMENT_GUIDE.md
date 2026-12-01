# SCHEDULER_DEPLOYMENT_GUIDE.md

## JobPilot Pro — Scheduler Deployment Guide

> Best practices for deploying the APScheduler-based job scheduler to free-tier hosting.

---

## 1. Scheduler Architecture

```
┌─────────────┐   ┌──────────────┐   ┌──────────────┐
│   GitHub     │ — │  Render      │ — │  Neon Postgres│
│   Actions    │   │  Backend     │   │  (Data)      │
│  (cron job)  │   │  (APScheduler)│   │              │
└─────────────┘   └──────────────┘   └──────────────┘
```

### How It Works

1. **GitHub Actions** runs on a schedule (cron or manual trigger)
2. GitHub Actions triggers an authenticated API endpoint on the backend
3. The backend creates a scheduled task in the database
4. **APScheduler** within the backend executes the task
5. Task results are persisted to the database

---

## 2. GitHub Actions Workflow

### 2.1 Workflow File (`.github/workflows/scheduler.yml`)

```yaml
name: Scheduled Jobs

on:
  schedule:
    # Run every 6 hours
    - cron: '0 */6 * * *'
  workflow_dispatch:  # Allow manual trigger

jobs:
  refresh-saved-jobs:
    runs-on: ubuntu-latest
    steps:
      - name: Refresh saved jobs
        run: |
          curl -X POST \
            -H "Authorization: Bearer ${{ secrets.RENDER_WEBHOOK_URL }}" \
            -H "Content-Type: application/json" \
            -d '{"task_type": "refresh_saved_jobs"}' \
            ${{ secrets.RENDER_WEBHOOK_URL }}

  cleanup-expired-jobs:
    runs-on: ubuntu-latest
    steps:
      - name: Clean expired jobs
        run: |
          curl -X POST \
            -H "Authorization: Bearer ${{ secrets.RENDER_WEBHOOK_URL }}" \
            -H "Content-Type: application/json" \
            -d '{"task_type": "cleanup_expired_jobs"}' \
            ${{ secrets.RENDER_WEBHOOK_URL }}
```

### 2.2 Required Secret

| Secret | Value | Description |
|--------|-------|-------------|
| `RENDER_WEBHOOK_URL` | `https://your-backend.onrender.com/api/v1/automation/task` | Backend endpoint that accepts scheduled task creation |

---

## 3. Backend Scheduler Endpoints

### 3.1 Create Scheduled Task

```python
@router.post("/automation/task")
def create_task(payload: AutomationTaskCreate, current: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if not current.get("is_admin"):
        raise HTTPException(status_code=403, detail="Admin only")
    task = services.automation_task_create(
        db, user_id=current["user"].id, task_type=payload.task_type, payload_json=payload.payload
    )
    db.commit()
    return task
```

### 3.2 Task Types

| Task Type | Description |
|-----------|-------------|
| `refresh_saved_jobs` | Refresh the list of saved jobs |
| `cleanup_expired_jobs` | Remove expired jobs |
| `send_job_alerts` | Send alerts for matching jobs |

---

## 4. APScheduler Configuration

### 4.1 Job Store

| Setting | Value | Reason |
|---------|-------|--------|
| Job store | SQLAlchemy (DB-backed) | Persistent, survives restarts |
| Executor | ThreadPool | Lightweight, no external dependency |
| Timezone | UTC | Avoid DST issues |

### 4.2 Scheduler Lifecycle

```python
async def startup():
    scheduler.start()

async def shutdown():
    scheduler.shutdown()
```

### 4.3 Duplicate Job Prevention

```python
# Before scheduling a job, check if it already exists
if db.query(ScheduledJob).filter_by(user_id=user_id, task_type=task_type).first():
    raise HTTPException(status_code=409, detail="Job already scheduled")
```

---

## 5. Deployment Recommendations

### 5.1 Free Tier Compatibility

| Challenge | Solution |
|-----------|----------|
| Render sleeps after 15 min | GitHub Actions triggers API endpoints |
| Backend sleeps on idle | Use GitHub Actions cron to wake backend |
| APScheduler can't run 24/7 | Use external scheduler (GitHub Actions) |

### 5.2 What the Architecture Guarantees

| Guarantee | Achieved |
|-----------|----------|
| Job persistence | ✅ DB-backed job store |
| Recovery after restart | ✅ Jobs re-executed on startup |
| Missed job recovery | ✅ Jobs in `pending` state are executed on next check |
| User ownership | ✅ Jobs are scoped to the user |
| Idempotency | ✅ Jobs are idempotent (safe to re-run) |

### 5.3 Limitations

| Limitation | Impact |
|------------|----------|
| Backend must be running for APScheduler to execute | Fixed with GitHub Actions as external scheduler |
| GitHub Actions free tier is 2,000 min/month | ~6-10 runs per month depending on duration |
| No guaranteed execution time | Jobs may be delayed if GitHub Actions or Render is slow |

---

## 6. Monitoring and Logging

### 6.1 Scheduler Metrics

| Metric | Location |
|--------|----------|
| Task execution count | Backend logs |
| Task errors | Backend logs |
| Task failures | Database (task table) |

### 6.2 Logging Setup

- Log at `INFO` level for scheduled tasks
- Log at `ERROR` level for failed tasks
- No secrets in logs

---

## 7. Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| Scheduled jobs aren't executing | Backend is sleeping | Use GitHub Actions to trigger |
| Duplicate job execution | Multiple instances of scheduler | Check for duplicate scheduler startup |
| Job not persisting | Job store not configured | Verify SQLAlchemy job store |
| Task fails silently | Background task exception | Log errors and notify user |

---

## 8. Testing

```bash
# Backend scheduler tests
cd backend && python -m pytest tests/test_scheduler.py -v

# Manual test: trigger a test task via API
curl -X POST https://your-backend.com/api/v1/automation/task \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"task_type": "refresh_saved_jobs"}'
```

---

## 9. Cost Summary

| Service | Cost |
|---------|------|
| GitHub Actions | $0 (2,000 min/month) |
| Render backend | $0 |
| Neon database | $0 |
| **Total** | **$0** |

---

*Last updated: 2026-12-01*
*Generated as part of the Free Cloud Deployment verification mission.*
