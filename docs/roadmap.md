# AI JobPilot Pro — Implementation Roadmap

**Phased, incremental delivery.** Each phase must be complete and validated before the next begins.

---

## Phase 0 — Foundation & Tooling
- [ ] Repository initialized (monorepo layout + root `package.json`; Turborepo or npm workspaces)
- [ ] Shared `packages/shared-types` + `packages/validation`
- [ ] `.gitignore`, `.env.example`, CI lint/test workflows
- [ ] Database migration tooling (Alembic) scaffolded
- [ ] Dev: `docker-compose up` → Postgres + Redis up

## Phase 1 — Architecture & Foundation
- [ ] `backend`: app entry (`main.py`), config, DB session, engine, core (security/deps/exceptions/logging)
- [ ] `backend`: Auth router + models + schemas (users, auth, JWT, bcrypt) + login/register flows + test
- [ ] `backend`: DB migrations (initial) + health check endpoint
- [ ] `backend`: `tests/` scaffold + smoke tests
- [ ] `web`: Next.js app shell + shadcn/ui + layout + page skeletons
- [ ] `extension`: MV3 project scaffold (manifest, service worker, content, popup, side_panel skeletons)
- [ ] Shared API client generated from OpenAPI
- [ ] End-to-end smoke: register → login → auth cookie; dashboard loads skeleton

## Phase 2 — Candidate Profile & Resume
- [ ] `backend`: user_profiles, work_experience, education, skills, certifications models + schemas
- [ ] `backend`: resume upload (PDF/DOCX/TXT) → object storage + PII encryption + parsed fields
- [ ] `backend`: master profile composition from structured tables
- [ ] `backend`: job-specific resume generation (AI) + ATS scoring + versioned `resume_versions`
- [ ] `web`: profile onboarding UI + resume editor + version selector
- [ ] `extension`: master-resume selection + upload
- [ ] Acceptance: upload resume → parse → master profile → tailor version → download DOCX

## Phase 3 — Job Discovery & Matching
- [ ] `backend`: `companies`, `company_career_pages`, `jobs`, `job_sources`, `job_match_scores` models
- [ ] `backend`: `services/job-discovery` (multi-source ingestion stub; official APIs + permitted feeds)
- [ ] `backend`: deduplication (canonical URL + fingerprint) + `job_search_history`
- [ ] `backend`: `services/matching-engine` — explainable score with factor breakdown
- [ ] `web`: job discovery UI + recommendations + filters + match score display
- [ ] Acceptance: discover real jobs → match score computed → explainable breakdown shown

## Phase 4 — Chrome Extension Autofill
- [ ] `extension`: popup + side panel + job detection + form detection + field mapping UI
- [ ] `extension`: field mapping engine (semantic classification) + resume selection
- [ ] `extension`: ATS adapters (Greenhouse, Lever, Workday, SmartRecruiters, Ashby, iCIMS, Taleo, Naukri, LinkedIn Easy Apply, Foundit, Indeed, company portals) + generic fallback
- [ ] `extension`: AI answer assistant (screening questions) + resume upload automation + verification
- [ ] Acceptance: detect a real job page form → map fields → fill preview → save workflow

## Phase 5 — Application Automation
- [ ] `backend`: `applications`, `application_events`, `application_documents`, `screening_questions`, `screening_answers`, `interview_records` models
- [ ] `backend`: application workflow engine (state machine: DISCOVERED → JOB_VERIFIED → ... → SUBMITTED/CONFIRMED/FAILED)
- [ ] `backend`: idempotency + retry + checkpoint + recovery
- [ ] `backend`: automation scheduler (cron + per-user limits, cooldown, retry limits)
- [ ] `extension`: multi-step handling + dynamic fields + MutationObserver + verification
- [ ] Acceptance: workflow drives an end-to-end application; verification records outcome; unknown status requires manual review

## Phase 6 — AI Career Agent & Notifications
- [ ] `backend`: `services/ai` provider-agnostic client + structured outputs + prompt versioning + fallbacks + token/cost tracking
- [ ] `backend`: interview preparation (technical/HR/behavioral/leadership/Fabric/Power BI)
- [ ] `backend`: `notifications` (Chrome/email/Telegram bot) + `notification_preferences`
- [ ] `web`: AI Career Agent + natural-language "Job Search Copilot"
- [ ] Acceptance: ask Copilot "Find Power BI Lead jobs in Gurgaon last 3 days" → results appear

## Phase 7 — Analytics & Administration
- [ ] `backend`: `analytics` (conversion funnels, source/company/title performance, resume performance)
- [ ] `web`: analytics dashboard (Recharts) + notification center + settings
- [ ] `admin/`: admin dashboard (users, jobs indexed, applications, AI usage/costs, queue, errors, storage)
- [ ] Acceptance: GA gives actionable insights; admin sees system health

## Phase 8 — Testing, Security & Production
- [ ] Backend unit + integration tests (≥80% coverage target)
- [ ] Extension tests (popup, side panel, form detection, field mapping, autofill, multi-step, recovery)
- [ ] E2E tests with Playwright (mock job sites: GHG, Lever, Workday, generic)
- [ ] Security audit (pen-test, dependency scan, CSP review, secret scan)
- [ ] Performance + load + observability (structured logs, error tracking, uptime, task monitoring)
- [ ] Extension packaging + Chrome Web Store submission + versioning
- [ ] Docker + docker-compose + environment templates + backup/recovery docs

---

## Parallel Workstreams

| Workstream | Lead owner | Depends on |
|---|---|---|
| Backend & DB | Backend API | Phase 0 |
| Web dashboard | Frontend | Phase 1 (shared types) |
| Chrome extension | Extension | Phase 1 + Phase 3 (job model) |
| AI engine | AI/backend | Phase 1 + Phase 2 |
| Infrastructure | DevOps | Phase 0 |

---

## Alternative Economy (MVP-first)
If the full 8-phase scope is blocked, the **minimum viable slice** is:
1. Backend scaffold (auth + DB) — Phase 1
2. Resume upload + master profile — Phase 2
3. Job discovery (multi-source) + explainable matching — Phase 3
4. Chrome extension: detect form + map fields + preview autofill — Phase 4

That yields a working product that "can detect a real supported job application form, accurately map the candidate's profile, autofill it, and save the application workflow" — the milestone the spec itself calls most important.
