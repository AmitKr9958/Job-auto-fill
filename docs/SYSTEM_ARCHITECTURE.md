# JobPilot Pro — System Architecture

**Repository:** `AmitKr9958/Job-auto-fill`  
**Branch:** `feature/production-hardening`

---

## 1. High-Level Topology

```
+---------------------------+        HTTPS / REST (Bearer JWT)       +-----------------------------------+
|   Next.js 16.5 Frontend   | -------------------------------------> |     FastAPI Backend (/api/v1)     |
|   (Vercel / localhost)    |                                        |  - Auth + Token Version / JTI     |
+-------------+-------------+                                        |  - Jobs / Match / Resume / Apps   |
              |                                                      |  - AES-256-GCM File & Token Crypto|
              | chrome.runtime /                                     |  - APScheduler (optional worker)  |
              | window.postMessage                                   |  - AI Proxy (hosted_consent gate) |
              v                                                      +----+------------+------------+----+
+---------------------------+                                             |            |            |
| Chrome Extension (MV3)    | <-------------------------------------------+            |            |
| - content.ts + form-engine|   REST sync (jobs, profile, apps)           |            |            |
| - step-detector + overlay |                                             v            v            v
| - popup + side_panel      |                                       +-----------+ +--------+ +-------------+
+-------------+-------------+                                       |PostgreSQL | | Redis  | | Hosted Free |
              |                                                     |  (Neon)   | |(optnl) | | AI (opt-in) |
              | http://127.0.0.1:11435 (PNA + Origin Allowlist)     +-----------+ +--------+ +-------------+
              v                                                                                     ^
+---------------------------+     http://127.0.0.1:11434/v1                                         |
| Local Ollama Companion    | ----------------------------------> Local Ollama Runtime (Default) ---+
+---------------------------+                                       (backend uses direct localhost when local)
```

---

## 2. Subsystems & Responsibilities

| Subsystem | Location | Tech Stack | Core Responsibility |
|---|---|---|---|
| **Web Application** | `frontend/` | Next.js 16.5 App Router, React 19, Tailwind CSS v4, Recharts, TypeScript | Authenticated SaaS dashboard (`overview`, `jobs`, `resume`, `applications`, `automation`, `settings`, auth recovery routes) |
| **API Server** | `backend/app/` | Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2, Alembic | REST API (`/api/v1/*`), JWT + JTI/version revocation, business rules, AES-256-GCM encryption, deterministic matching, AI proxy |
| **Relational Store** | `backend/app/db/` | PostgreSQL 17 (local) / Neon PostgreSQL (cloud) | Normalized 38-table operational schema (`users`, `jobs`, `applications`, `resumes`, `scheduled_jobs`, `ai_usage_logs`, etc.) |
| **Artifact Storage** | `ARTIFACTS_DIR` (`data/artifacts/resumes/{user_id}/...`) | Encrypted binary blobs (`JPR1` AES-256-GCM) + DB `resume_sections.content` | Stores encrypted resume bytes locally on disk (`artifacts/resumes/{user_id}/{uuid}.{ext}.enc`); DB stores parsed `resume_sections.content` + `user_profiles` metadata. Shared S3/object storage is required on ephemeral Render Free dynos for cross-deploy file persistence. |
| **Background Scheduler** | `backend/app/services/scheduler.py` | APScheduler (`SQLAlchemy` persisted `ScheduledJob` + `ScheduledJobRun`) | Runs user-configured `send_job_alerts`, `refresh_saved_jobs`, `score_boost`, and admin `cleanup_expired`. Toggle via `SCHEDULER_ENABLED` so API replicas can isolate a dedicated worker process. |
| **Local AI Companion** | `backend/app/companion.py` | FastAPI on `127.0.0.1:11435` | Loopback bridge for hosted Vercel dashboard & Chrome extension to call local Ollama (`11434`) using Bearer token + CORS origin/extension policy + Chrome PNA headers (`docs_url=None`, `redoc_url=None`). |
| **Chrome Extension** | `apps/extension/` | Manifest V3, React, TypeScript, esbuild | Career page detection, deterministic field classification, multi-step autofill (`step-detector`), sensitive-field gating, answer library, backend sync |

---

## 3. Security & Privacy Boundaries

1. **Zero Secret Leakage:** Backend signing keys (`SECRET_KEY`), encryption keys (`RESUME_ENCRYPTION_KEY`, `OAUTH_ENCRYPTION_KEY`), database URLs, and server-side AI keys never enter `NEXT_PUBLIC_*`, `.next` bundles, or extension storage.
2. **Token Storage:** Web dashboard keeps JWTs in `sessionStorage` + explicit `logout` JTI revocation + `token_version` invalidation on password reset/change; extension stores tokens in `chrome.storage.local`.
3. **Human Approval Gate:** Extension & API require explicit human action before submitting any job application (`PUT /api/v1/applications/{id}/submit?confirm=true`).
4. **Deployed Security Middleware (`backend/app/main.py`):** CORS exact origin list (`allow_origins=settings.BACKEND_CORS_ORIGINS`, never `*` with credentials), HSTS (in deployed envs), `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cache-Control`, `X-Request-ID` headers; per-route payload caps (`64 KB` AI proxy, `10 MB` resume upload); trusted proxy IP extraction; and optional Redis-backed rate limiting + token revocation blocklist (`REDIS_URL`). (Next.js `frontend/next.config.js` enforces strict frontend Content-Security-Policy headers.)
