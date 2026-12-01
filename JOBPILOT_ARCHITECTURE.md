# JOBPILOT ARCHITECTURE

**Date:** 2026-12-01
**Repo:** https://github.com/AmitKr9958/Job-auto-fill
**Branch:** feature/production-hardening (commit bd50418)

---

## Architecture Overview

AI JobPilot Pro is a production-grade, AI-powered job search, resume optimization, and application automation platform. It is composed of four layers:

1. **Chrome Extension** (Manifest V3, React/TypeScript/Vite)
2. **Web Dashboard** (Next.js/React/TypeScript)
3. **Backend API** (FastAPI, SQLAlchemy, PostgreSQL, Redis)
4. **AI/ML Services** (Ollama, OpenAI-compatible, local models)

---

## Container/Deployment Architecture

The platform is containerized and deployable via Docker Compose:

```
┌───────────────────────────────────────────────┐
│  docker-compose.yml                          │
│  - postgres:5432 (jobpilot_test)             │
│  - redis:6379 (jobpilot_test)                │
│  - backend (FastAPI)                         │
│  - frontend (Next.js)                        │
│  - extension (MV3 bundle)                    │
└───────────────────────────────────────────────┘
```

**Service Details:**
- **PostgreSQL** on port 5433 (local dev) / 5432 (docker-compose)
- **Redis** on port 6379 for caching and background jobs
- **Backend** on port 8000 (FastAPI, Uvicorn)
- **Frontend** on port 3000 (Next.js)
- **Extension** → browser (Manifest V3, Chrome)

---

## Module / Layer Architecture

### 1. Chrome Extension (apps/extension/)

Layout:
- `src/background/` — Service worker (background.ts)
- `src/content/` — Content scripts for form detection (content.ts)
- `src/popup/` — Extension popup UI
- `src/side_panel/` — Dashboard side panel
- `src/lib/` — Shared utilities (storage, messaging, types)
- `src/ats-adapters/` — ATS-specific form adapters

Key files:
- `extension/src/background/background.ts` — Service worker entry
- `extension/src/content/content.ts` — Form detection and autofill logic
- `extension/src/popup/popup.tsx` — Extension popup
- `extension/src/side_panel/side_panel.tsx` — Dashboard integration

### 2. Web Dashboard (frontend/)

Layout:
- `frontend/src/app/` — Next.js app router pages
- `frontend/src/components/` — React components
- `frontend/src/lib/` — Utilities

Key files:
- `frontend/src/app/page.tsx` — Dashboard main page
- `frontend/src/components/stat-card.tsx` — Stats widget
- `frontend/src/components/growth-monitoring-widget.tsx` — Analytics

### 3. Backend API (backend/)

Layout:
- `backend/app/main.py` — FastAPI app factory
- `backend/app/api/` — API routers (auth, users, jobs, applications, etc.)
- `backend/app/db/` — SQLAlchemy models, session, migrations
- `backend/app/services/` — Business logic
- `backend/app/core/` — Security, dependencies, exceptions
- `backend/app/tests/` — Pytest test suite

Key files:
- `backend/app/main.py` — App factory with lifespan and middleware
- `backend/app/api/auth_router.py` — Authentication and JWT
- `backend/app/api/resume_router.py` — Resume upload and parsing
- `backend/app/api/matching_router.py` — Job matching

### 4. AI/ML Services (backend/app/services/)

- `ai.py` — Ollama/OpenAI-compatible AI client
- `job.py` — Job matching engine
- `match.py` — Deterministic 8-factor matching algorithm
- `resume.py` — Resume parsing and composition
- `work_experience.py` — Work experience service

---

## Data Model

### Core Tables (33 total)

| Domain | Tables |
|--------|--------|
| **User** | `users`, `user_profiles`, `user_integrations`, `user_preferences` |
| **Jobs** | `companies`, `jobs`, `job_match_scores`, `job_sources`, `job_search_history` |
| **Applications** | `applications`, `application_events`, `application_documents`, `screening_questions`, `screening_answers` |
| **Resumes** | `resumes`, `resume_versions`, `resume_sections` |
| **AI & Automation** | `ai_usage_logs`, `automation_tasks`, `automation_logs`, `notifications`, `notification_preferences` |
| **Interview & Career** | `interview_records`, `interview_preparation`, `screening_questions` |
| **Audit & Ops** | `audit_logs`, `job_search_history` |

### Key Relationships

- `users` → `applications` (1:N, user owns their applications)
- `users` → `resumes` (1:N)
- `users` → `job_match_scores` (1:N)
- `applications` → `application_events` (1:N)
- `jobs` → `job_match_scores` (1:N)

---

## Data Flow: Job Discovery and Matching

```
1. User imports jobs from sources (Naukri, LinkedIn, company pages, etc.)
   ↓
2. Backend normalizes, deduplicates, and persists sources
   ↓
3. Matching engine scores each job against user profile (8-factor deterministic)
   ↓
4. High/medium score jobs are shortlisted
   ↓
5. User can tailor resume for specific job (AI or template)
   ↓
6. User applies via extension (with explicit approval)
   ↓
7. Application tracker updates status
   ↓
8. Audit log records every action
```

---

## Data Flow: AI Generation

```
1. Extension sends request to backend (via gateway)
   ↓
2. Backend validates JWT, checks model allowlist
   ↓
3. Backend calls Ollama/OpenAI-compatible upstream
   ↓
4. Response returned to extension
   ↓
5. Extension shows user the result
   ↓
6. User can edit before applying
```

---

## Data Flow: Application Automation

```
1. User opens a job application page
   ↓
2. Extension content script detects form fields
   ↓
3. AI predicts field values (resume, personal info)
   ↓
4. User reviews and approves each field
   ↓
5. Extension submits form (with explicit user confirmation)
   ↓
6. Application saved to database
   ↓
7. Audit log records the submission
```

---

## Key Security Controls

| Control | Implementation |
|---------|---------------|
| **Authentication** | JWT with short-lived access tokens, refresh tokens |
| **Authorization** | RBAC with role-based permissions |
| **Password hashing** | bcrypt (passlib) |
| **CORS** | Configurable origins, credentials allowed |
| **Rate limiting** | Per-user and per-endpoint limits |
| **File uploads** | MIME type validation, size limits, path traversal protection |
| **Audit trail** | `audit_logs` table with user, action, timestamp |
| **Encrypted storage** | Encrypted resume files, Ollama credentials |
| **Injection protection** | SQL parameterised queries, XSS-safe templates |

---

## Tech Stack Summary

| Layer | Technology |
|-------|------------|
| Backend | FastAPI, Pydantic v2, SQLAlchemy 2.x, PostgreSQL, Redis, Alembic |
| Frontend | Next.js, React, TypeScript, Tailwind CSS, shadcn/ui |
| Extension | Manifest V3, React, TypeScript, Vite, Tailwind CSS |
| AI | Ollama (local), OpenAI-compatible APIs |
| Infrastructure | Docker Compose, GitHub Actions CI, Alembic |
| Testing | pytest, Playwright, Chrome DevTools Protocol |

---

## Deployment Architecture

Production deployment uses Docker Compose:

```
┌───────────────────────────────────────────────┐
│  infra/docker-compose.yml                    │
│  - postgres:5432 (production database)       │
│  - redis:6379 (cache + queue)                │
│  - backend (FastAPI)                         │
│  - frontend (Next.js)                        │
│  - reverse proxy (nginx)                     │
└───────────────────────────────────────────────┘
```

**Deployment options:**
1. **Local standalone:** `docker-compose up` (Docker Compose)
2. **Prod-ready:** `infra/production/` (Kubernetes/Helm charts, documented for future)
3. **Cloud:** AWS ECS, GCP Cloud Run, or Azure Container Apps (documented patterns)

---

## Quality Gates

| Stage | Requirement |
|-------|-------------|
| Unit tests | 90%+ coverage on core services |
| Integration tests | All API endpoints tested |
| E2E tests | Chrome extension + full user journey |
| Security audit | No critical or high-severity findings |
| Performance | Page load < 2s, API < 500ms |
| Accessibility | WCAG 2.1 AA |

---

## Scalability

| Component | Current Scale | Target Scale |
|-----------|--------------|--------------|
| PostgreSQL | 33 tables, 10k rows | 1M+ rows |
| Redis | Cache + queue | 50k concurrent users |
| Backend | Single instance | Horizontal scaling |
| Extension | Single user | Cross-platform |

---

## Data Retention and Backup

| Data | Retention | Backup |
|------|-----------|--------|
| User data | Indefinite (user can request deletion) | Daily |
| Job search history | 1 year | Weekly |
| Audit logs | 5 years | Monthly |
| AI usage logs | 90 days | Weekly |

---

## Monitoring and Observability

| Metric | Source |
|--------|--------|
| API latency | FastAPI + Prometheus metrics |
| Extension performance | CDP logs |
| Database queries | `EXPLAIN ANALYZE` |
| AI latency | `ai_usage_logs` |
| Error rates | Sentry (configured) |

---

## Deployment Checklist

- [ ] PostgreSQL running
- [ ] Redis running
- [ ] `cp .env.example .env`
- [ ] Configure `DATABASE_URL`, `REDIS_URL`, `SECRET_KEY`
- [ ] Run migrations: `alembic upgrade head`
- [ ] Start backend: `uvicorn backend.app.main:app`
- [ ] Start frontend: `npm run dev`
- [ ] Load extension in Chrome
- [ ] Configure AI provider (Ollama or OpenAI-compatible)
