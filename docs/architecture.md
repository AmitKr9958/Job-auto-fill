# AI JobPilot Pro — System Architecture

**Version:** 1.0
**Status:** Architecture decision record (Phase 1 start)
**Author:** AI JobPilot Pro engineering

---

## 1. Product Overview

AI JobPilot Pro is a full-stack AI-powered job search, resume optimization, and application-automation platform. It discovers jobs from multiple sources, matches them to a candidate profile with explainable scores, tailors resumes/ cover letters, and automates form filling — with a **human-in-the-loop approval policy** (auto-apply is OFF by default; the agent pauses on CAPTCHA, auth walls, and requires human review before submission).

**Product lines:**
- **Chrome Extension** (MV3, React, TypeScript, Vite, Tailwind) — job detection, form detection, autofill, side panel.
- **Web Dashboard** (Next.js, React, TypeScript, Tailwind, shadcn/ui, Recharts) — candidate profile, resume studio, job discovery, application tracker, analytics, admin.
- **Backend API** (Python, FastAPI, Pydantic, SQLAlchemy, PostgreSQL, Redis + Celery/Dramatiq) — auth, jobs, applications, resume engine, AI engine, automation engine, admin.
- **AI Engine** — provider-agnostic (OpenAI-compatible, OpenRouter, Anthropic-compatible, local Ollama). Structured JSON outputs, schema validation, fallbacks, prompt versioning.

---

## 2. Architectural Style

**Layered, modular monolith with clear boundaries, deployed as separate services:**

```
Client (Edge)  ──HTTP/JSON──>  API Gateway (FastAPI)  ──N+1──>  Data Layer (Postgres + Redis)
   │                        │
   └────WebSocket/SSE───────┘      │
                                   ▼
                            Background Queue (Celery/Dramatiq)
                                   │
                    ┌──────────────┴──────────────┐
                    ▼                             ▼
              AI Service (LLM)              Automation Engine (browser pool)
```

**Key properties:**
- **Modular**: backend split by domain (auth, users, jobs, applications, resumes, AI, automation, notifications, admin).
- **Provider-agnostic AI**: swap or add LLM providers without touching business logic.
- **Explainable scoring**: match scores come with a per-factor breakdown (skills 25%, experience 20%, responsibilities 15%, designation 10%, industry 10%, location 5%, compensation 10%, growth 5%).
- **Human-in-the-loop**: submissions are gated behind review/approval; no silent auto-submit.
- **Recoverable**: tasks checkpoint, idempotent, retry with exponential backoff; browser jobs resume when the browser session is available.

---

## 3. System Context (overview)

The full diagram is in `architecture.html` (dark-themed SVG, self-contained). The key components:

| Component | Tech | Role |
|---|---|---|
| Chrome Extension | MV3 · React · TS · Vite · Tailwind | Job/form detection, autofill, side panel, sync |
| Web Dashboard | Next.js · shadcn/ui · Recharts · RQ | Profile, resume studio, discovery, tracker, analytics, admin |
| Backend API | FastAPI · Pydantic · SQLAlchemy | REST + SSE/WebSocket, auth, CRUD, AI, automation orchestration |
| AI Service | Provider-agnostic LLM | Match, resume rewrite, cover letter, screening answers, field classification |
| Scheduler | Celery/Dramatiq + Redis | Scheduled discovery, recurring research, queue |
| Automation Engine | Python + async + Playwright | Multi-step form filling, validation, submission verification |
| PostgreSQL | 33 tables | Persistent state, row-level security, audit logs |
| Redis | Cache, job queue, sessions, rate-limit | Broker for background tasks, caching |
| Object Storage | S3-compatible | Resumes, PDFs, cover letters (AES-256-GCM encrypted) |
| AI Provider | Ollama / OpenRouter / third-party | LLM inference (API key stored server-side only) |
| Job Sources | Naukri, LinkedIn, Indeed, Foundit, Glassdoor, Wellfound, Instahyre, Cutshort, GHG, Lever, Workday, SmartRecruiters, Ashby | Multi-source job ingestion (official APIs + permitted public feeds) |

---

## 4. Deployment Topology

```
dev/localhost   : docker-compose (Postgres + Redis + backend uvicorn)
staging         : same compose, staging env vars, no traffic shaping
production      : separate backend (managed), managed Postgres, managed Redis,
                  object storage, Next.js on Vercel, extension on Chrome Web Store
```

**Infra files:** `infra/docker-compose.yml`, `infra/.env.example`, CI/CD in `.github/workflows/`.

---

## 5. Key Design Decisions & Trade-offs

| Decision | Rationale | Trade-off |
|---|---|---|
| **Python/FastAPI + SQLAlchemy + Alembic** | Mature async DB access, strong typing, great OpenAPI generation, easy AI integrations (Ollama/OpenAI clients) | More verbose than Node for some tasks; still, ecosystem maturity wins for a data-heavy app |
| **PostgreSQL** | ACID, row-level security, JSONB for flexible fields, 33-table schema matches spec exactly | Requires managed instance in prod (dev can use SQLite via env var for speed) |
| **Redis + Celery/Dramatiq** | Robust task queue, scheduling, rate-limit cache | Adds infra dependency; dev can disable queue and run tasks synchronously |
| **Provider-agnostic AI** | Avoids lock-in to one LLM vendor; Ollama for local dev, cloud for prod | Abstraction layer adds complexity; each provider needs structured-output/knowning |
| **Manifest V3 extension** | Chrome's current standard, suspension-safe with service workers | Service worker lifecycle is more constrained than classic background pages |
| **Human-in-the-loop approval** | Safety requirement: auto-apply OFF by default | Slower than fully automated applications; but required for trust/safety |
| **Modular monorepo** | One repo, shared types, independent deploys per app | CI must build each app separately; workspace tooling needed |

---

## 6. Authentication & Security

- **Auth**: JWT (HS256) short-lived access + rotating refresh tokens; bcrypt (cost 12) password hashing.
- **Encryption at rest**: AES-256-GCM for PII, resumes, and documents.
- **Row-level access**: PostgreSQL RLS on `users` tables; app enforces tenant isolation.
- **Rate limiting**: Redis-backed, per-user and per-IP.
- **Audit logs**: every create/update/delete logged to `audit_logs`.
- **No secrets in frontend/extension**: all provider credentials stored on backend only.
- **CSP**: extension content scripts and service worker follow least-privilege permissions.

---

## 7. Data Flow — End to End

1. **Onboarding**: user uploads master resume (PDF/DOCX/TXT) → PII encrypted → stored in object storage + parsed into structured tables.
2. **Discovery**: scheduler queries job sources → ingest jobs → deduplicate via canonical URL + fingerprint → store in `jobs`.
3. **Matching**: `job_match_scores` computes explainable 0–100 score per job vs candidate profile.
4. **Shortlisting**: user configures thresholds → dashboard surfaces high-match jobs.
5. **Tailoring**: AI generates job-specific resume (versioned) → saved to `resume_versions`, `resume_sections`, `cover_letters`.
6. **Applying**: user clicks autofill on a job page → extension detects form → maps fields → AI writes screening answers → user reviews → user approves → submission → verified, idempotency key → status saved to `applications` + `application_events`.
7. **Tracking**: `application_events` and `applications.status` drive the dashboard and notifications.
8. **Analytics**: read from `job_match_scores`, `applications`, `interview_records`.

---

## 8. Compatibility & Standards

- Chrome MV3 (manifest v3), works on Chromium-based browsers (Edge, Brave, Chrome).
- OpenAPI (Swagger UI / ReDoc) at `/docs` and `/redoc`.
- TypeScript throughout; shared types in `packages/shared-types`.
- Node 20+ / Python 3.12+.
- Docker + docker-compose for local/prod-like env.

---

## 9. Appendix: Document Map

| File | Purpose |
|---|---|
| `docs/architecture.html` | Architecture diagram (SVG) |
| `docs/database-schema.html` | ER diagram (SVG) |
| `docs/monorepo.md` | Monorepo structure |
| `docs/roadmap.md` | Implementation roadmap |
| `docs/risks.md` | Risks + service dependencies |
| `docs/feature-checklist.md` | Feature-wise checklist |
| `docs/api-documentation.md` | API contract & endpoints |
| `docs/deployment-guide.md` | Production deployment |
| `docs/installation-guide.md` | Local dev setup |
| `docs/user-guide.md` | User documentation |
| `docs/extension-guide.md` | Extension development & packaging |
