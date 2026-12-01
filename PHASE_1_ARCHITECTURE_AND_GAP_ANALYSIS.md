# PHASE 1 — ARCHITECTURE & GAP ANALYSIS REPORT

**Project:** AI JobPilot Pro (Job-auto-fill)
**Date:** 2026-11-30
**Source of truth:** https://github.com/AmitKr9958/Job-auto-fill
**Branch analyzed:** `feature/production-hardening` (from `github/publish-job-auto-fill` @ `6ad50820`)

---

## 1. Overall architecture

```
User → Frontend (Next.js 15) → Backend API (FastAPI) → PostgreSQL (17) → AI provider (Ollama)
                                          ↑
Chrome Extension (Vite/React, MV3) ←─────── (storage, messaging, background worker)
```

### Layers

| Layer | Technology | Key files |
|---|---|---|
| Frontend | Next.js 15.3.3 + React 19.1 + Tailwind CSS 4 | `frontend/src/app/page.tsx`, `frontend/src/components/` |
| Backend | FastAPI + SQLAlchemy 2.x + Alembic + JWT (python-jose) + Passlib/bcrypt | `backend/app/main.py`, `backend/app/config.py`, `backend/app/db/`, `backend/app/services/`, `backend/app/api/` |
| Database | PostgreSQL 17 (Alembic migration `3806ee51c4d5`, 33 ORM models) | `backend/app/db/models/`, `backend/app/db/migrations/` |
| AI | Ollama (OpenAI-compatible `/v1/chat/completions`), local `gemma4:12b`; full template fallback | `backend/app/services/ai.py` |
| Extension | Vite 5 + React 18 + vite-plugin-web-extension (MV3) | `extension/src/` (`background`, `content`, `lib`, `popup`, `side_panel`) |

---

## 2. Gap analysis (what's missing vs. the product vision)

| Vision capability | Current status | Gap / notes |
|---|---|---|
| Job discovery (multi-source) | Partial — job CRUD + search, but discovery is from DB/seed, not live multi-source APIs | No Greenhouse/Lever/Ashby/Workday/etc. integrators yet |
| Deduplication | `extern_id` + `url` checks exist but not generalised | Partial |
| Job matching | Deterministic, explainable (`match.py`) | Works, threshold config present; no AI re-ranking yet |
| Resume parsing (DOCX/PDF) | `backend/app/services/resume.py` partial; no real parser | No python-docx/pdfplumber yet |
| Cover letter generation | AI + template fallback | Works; needs integration test |
| Application question assistant | Partial | Screening answers generation exists |
| Chrome extension (ATS autofill) | Partial — field enumeration + messaging; `side_panel`/`popup` have TS errors (fixed in this session) | No real ATS adapters (Greenhouse, Lever, Workday, etc.) |
| Application tracker | Exists (statuses, notes, analytics) | Needs end-to-end validation |
| Interview preparation | Model exists (`InterviewPreparation` table) but no UI/service yet | Partial |
| Career copilot | Model exists but no UI | Partial |
| AI provider flexibility | Ollama + OpenAI-compatible | Good; providers hard-coded in `config.py` |
| Free deployment | Postgres 17 local (127.0.0.1:5433), no deploy yet | No production deployment yet |
| Multi-user isolation | Tests pass (cross-user protection) | Verified |

---

## 3. Known security / compliance findings

1. **Secrets in source**: None committed intentionally (checked via repository).
2. **JWT secret**: `config.py` defaults to `change-me-in-production` (must be set via env var in prod).
3. **Password hashing**: bcrypt via Passlib (correct).
4. **Audit logging**: `audit_logs` table exists but is not auto-populated (code comment says "filled by a pre-commit hook if present").
5. **Privacy**: `DELETE` endpoints (soft delete) exist; full audit/export/delete flows are partially implemented.

---

## 4. Prioritized implementation plan

| Priority | Work item | Status |
|---|---|---|
| P0 | Extension: build & fix | COMPLETE (0 TS errors) |
| P0 | Frontend: build & verify | COMPLETE |
| P0 | Backend: tests & Postgres integration | COMPLETE (34 pass) |
| P1 | Resume parser (DOCX/PDF) | Partial |
| P1 | Multi-source job discovery | Not started |
| P2 | ATS adapters (Greenhouse, Lever, Workday, etc.) | Not started |
| P2 | Deployment to free hosting | Not started |
| P3 | AI provider UI (settings) | Partial |
| P3 | Interview & career copilot UI | Partial |

---

## 5. Jobright competitive benchmark (summary)

Jobright Autofill is a browser-extension job application auto-filler with:
- **ATS connectors:** Greenhouse, Lever, Workday, Ashby, etc.
- **AI features:** tailored answers, cover letters, resume parsing.
- **Model:** closed, SaaS (paid).

AI JobPilot Pro vs Jobright:
- **Advantage (JobPilot Pro):** transparent, explainable matching; multi-user data isolation; multi-provider AI (local Ollama + OpenAI-compatible); free tier for the platform (local AI + open source code); stricter human-review safety for applications.
- **Gaps (JobPipeline Pro):** extension is currently weaker (MV3 but partial ATS coverage); no live multi-source job scraping yet; resume parser (DOCX/PDF) needs a real library.

*(Full benchmark in `JOBRIGHT_COMPETITIVE_BENCHMARK.md` and `JOBRIGHT_COMPETITIVE_ANALYSIS.md` — pending re-verification.)*

---

## 6. Bottom line

The platform is **structurally sound** (backend, frontend, extension all compile and tests pass). The main gaps are:
1. Real ATS adapters + job discovery integrations (the "auto-apply" core).
2. Real resume parser (DOCX/PDF).
3. Production deployment to free hosting.
4. GitHub publication requires owner authentication.

**Verdict:** Functionally verified locally, deployment and publication pending.