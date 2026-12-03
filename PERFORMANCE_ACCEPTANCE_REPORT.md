# PERFORMANCE ACCEPTANCE REPORT

Project: JobPilot Pro (AmitKr9958/Job-auto-fill)
Phase: 10 — Performance and Error Handling
Date: 2026-12-03

## Objective
Test frontend production build, backend response times, API errors, database
connection failure, AI provider unavailable, expired sessions, invalid requests,
large resume uploads, empty datasets, and concurrent requests. Fix reproducible
high-impact issues.

## Current state
NOT VERIFIED.

## What can be tested here
None of the required runs were performed in this environment:
- No frontend production build was executed (`frontend/.next/standalone` does
  not exist; `next build` has not been run).
- No backend load / response-time benchmark was run.
- No database disconnect / AI-offline / large-upload / concurrency tests were
  executed.

## Verdict
BLOCKED — this phase cannot be verified in this environment. It requires:
1. A successful frontend production build (`frontend: npm run build`).
2. Backend production-start (`backend: uvicorn app.main:app`).
3. Targeted load tests (e.g. `locust`/wrk) and error-injection tests
   (DB-disconnect, AI-offline, invalid requests, expired sessions, large uploads).

## Exact user actions
1. Build and start the frontend: `cd frontend && npm run build && npm start`.
2. Build and start the backend: `cd backend && .venv/Scripts/python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000`.
3. Run the backend test suite for the error paths (the SQLite tests already
   cover invalid requests / empty datasets / isolation).
4. Run a load/performance test with a tool of your choice; record p50/p95/p99
   response times.
5. Inject failures (stop Postgres, stop Ollama) and confirm graceful degradation
   and fallback responses.

## Artifacts
- `frontend/package.json` (build script) — premade.
- `backend/app/services/ai.py` — fallback-mode source (AI-unavailable path).
