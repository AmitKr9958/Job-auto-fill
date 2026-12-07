# JobPilot Pro — Performance & Reliability Report

**Benchmark Environment:** FastAPI + Uvicorn (1 worker, matching Render Free memory constraints) + PostgreSQL 17 (`jobpilot_mig_test`) + APScheduler + Local Ollama (`qwen3.5:0.8b`, CPU)  
**Test Runner:** Verified via `phase3_9_db_perf_runner.py` (`task-2173`, `Command exited with code 0`)

---

## 1. Measured Latency & Concurrency Results (10 Parallel Workers, 20 Requests/Endpoint)

| Benchmark Workload | Min | Median | P95 | Max | Errors |
|---|---|---|---|---|---|
| `GET /api/v1/ready` (`20` concurrent requests) | `83.8 ms` | `207.11 ms` | `480.9 ms` | `516.28 ms` | `0` |
| `GET /api/v1/jobs?page=1&page_size=25` (`20` concurrent requests) | `71.98 ms` | `586.04 ms` | `1576.6 ms` | `1588.8 ms` | `0` |
| `GET /api/v1/applications?page=1&page_size=50` (`20` concurrent requests) | `71.66 ms` | `235.32 ms` | `976.26 ms` | `995.8 ms` | `0` |
| `POST /api/v1/jobs/search` (`keywords="Python"`) | — | `145.26 ms` | — | — | `0` |
| `~1.5 MB` TXT resume upload + `JPR1` AES-256-GCM encrypt | — | `863.17 ms` | — | — | `0` |
| `~1.5 MB` `JPR1` decrypt + `GET /download` | — | `91.37 ms` | — | — | `0` |
| `>10 MB` oversized upload boundary | — | — | — | — | `HTTP 413` |
| `35 KB` oversized JD prompt boundary (`max_length=25000`) | — | — | — | — | `HTTP 422` |
| `6 KB` large JD `POST /api/v1/ai/analyze-job` (CPU Ollama) | — | `120566.83 ms` | — | — | Graceful fallback (`deterministic`) |

---

## 2. Database Query, Pooling, & Concurrency Optimizations Verified
- **N+1 Query Elimination:** Measured via SQLAlchemy `before_cursor_execute` event listener on PostgreSQL 17:
  - `GET /api/v1/jobs?page=1&page_size=25` → **`4` total SQL queries** (`joinedload(models.Job.company)`).
  - `GET /api/v1/applications?page=1&page_size=50` → **`4` total SQL queries** (`joinedload(models.Application.job).joinedload(models.Job.company)`).
- **Unbounded Query Prevention:** Applied explicit SQL `.limit(...)` / pagination bounds on `upcoming_reminders` (`100`), `list_events` (`200`), `list_search_history` (`100`), `list_saved_searches` (`100`), `list_saved_jobs` (`page`/`page_size`, max `200`).
- **Connection Pool Resilience ([session.py](file:///C:/Users/amitk/jobpilot-pro/backend/app/db/session.py)):** Enabled `pool_pre_ping=True`, `pool_recycle=3600`, and PostgreSQL `connect_timeout=10`.
- **Rate Limiter O(1) Flood Eviction ([rate_limit.py](file:///C:/Users/amitk/jobpilot-pro/backend/app/core/rate_limit.py)):** Replaced `O(N^2)` eviction scans with O(1) `_single_hits` flood eviction + O(1) FIFO fallback under 2-hit saturation (`10.5k` flood benchmark passes `< 3s`).

---

## 3. Scheduler Recovery & Fault Tolerance Verified
- **Live APScheduler Execution (`task-2187`):** `* * * * *` `refresh_saved_jobs` executed autonomously across consecutive minutes (`10:44:02` and `10:45:00`, both `status: "succeeded"`).
- **Process Restart Recovery (`task-2173`):** Created a persisted DB scheduled job (`* * * * *`), terminated `uvicorn`, started a fresh `uvicorn` process (`SCHEDULER_ENABLED=true`), and confirmed automatic schedule reload and execution (`scheduler_restart_recovery_runs: 1`, `scheduler_latest_status: "succeeded"`).
- **Single-Worker Note:** On Render Free (`512 MB` RAM), `Dockerfile` intentionally runs 1 Uvicorn worker to avoid OOM; in-process `SCHEDULER_ENABLED` should remain `false` on multi-instance web dynos (`scheduler.yml` uses an external matrix runner + `concurrency.cancel-in-progress: false`).
