# JobPilot Pro — API Architecture (`/api/v1`)

**Framework:** FastAPI + Pydantic v2  
**OpenAPI Docs:** Available on the main FastAPI server (`/docs`, `/openapi.json`); disabled on the local Companion Bridge (`backend/app/companion.py` uses `docs_url=None, redoc_url=None`).

---

## 1. Router Surface

| Prefix | Router Module | Auth Requirement | Primary Capabilities |
|---|---|---|---|
| `/api/v1` | `health_router.py` | Public (`GET /health`, `GET /ready`) | Liveness probe & DB/Alembic readiness probe |
| `/api/v1/auth` | `auth_router.py` | Public login/register/forgot/reset/verify; Bearer for logout/change-password | Registration, OAuth2 password login, JTI + `token_version` revocation, password reset, email verification |
| `/api/v1/users` | `users_router.py` | Bearer JWT (self-only; no user list) | `/me`, `/me/profile`, `GET/PUT /me/preferences`, work experience, education, skills, certifications |
| `/api/v1/jobs` | `job_router.py` | Read/Discover/Match: Bearer JWT; Platform CRUD: Admin | Offset search (`page`/`page_size`), live multi-source sync (`arbeitnow`, `remotive`, `adzuna`, `greenhouse:<slug>`, `lever:<slug>`, `ashby:<slug>`), single & batch (`<=50`) match scoring |
| `/api/v1/saved-jobs` | `saved_jobs_router.py` | Bearer JWT (`user_id` isolated) | Save/soft-unsave/list bookmarked jobs (`is_deleted` restore safe) |
| `/api/v1/resumes` | `resume_router.py` | Bearer JWT (`user_id` isolated) | AES-256-GCM upload (`<= 10MB`), parse, decrypt download, section inspection, AI optimize, `.md` version download (plus client-side ATS `.txt`/`.json` export in UI) |
| `/api/v1/applications` | `application_router.py` | Bearer JWT (`user_id` isolated) | CRUD applications, reminder scheduling/clearing, `PUT /submit?confirm=true`, `ApplicationEvent` audit timeline |
| `/api/v1/interviews` | `interview_router.py` | Bearer JWT (`user_id` isolated) | Interview stage tracking, `PATCH` updates, soft-delete, & `job_id`/`application_id` ownership verification |
| `/api/v1/cover-letters` | `cover_letter_router.py` | Bearer JWT (`user_id` isolated) | AI/template tailored cover letter generation + saved drafts |
| `/api/v1/screening` | `screening_router.py` | Bearer JWT (`user_id` isolated) | Screening question drafting + answer persistence |
| `/api/v1/automation` | `automation_router.py` | Bearer JWT (cleanup schedule: Admin) | Automation tasks, logs, APScheduler `scheduled-jobs` (`?active_only=true|false`), toggle, & execution `runs` history |
| `/api/v1/notifications` | `notification_router.py` | Bearer JWT (`user_id` isolated) | In-app notifications feed, single & bulk mark-read (`/{id}/read`, `/read-all`), `GET/PUT /pref` channel preferences (`in_app`, `email`) |
| `/api/v1/analytics` | `analytics_router.py` | Bearer JWT (`user_id` isolated) | Date-filtered overview KPIs, application stage funnel, daily trends, match-score histogram |
| `/api/v1/ai` | `ai_proxy_router.py` | Bearer JWT (`hosted_consent` gated -> 403 if false for non-loopback) | `/providers`, `/status`, `/models`, `/test`, `/chat/completions`, `/analyze-job`, `/skills-gap`, `/interview-prep`, `/career-assistant` |
| `/api/v1/ai-usage` | `ai_usage_router.py` | Bearer JWT (`user_id` isolated) | AI token/latency/provider usage logs (`/` and `/usage-today`) |
| `/api/v1/integrations` | `integration_router.py` | Bearer JWT (`user_id` isolated) | AES-256-GCM encrypted third-party token storage & revocation |
| `/api/v1/tasks` | `tasks_router.py` | Machine `SCHEDULER_TOKEN` Bearer auth (`POST /run`) | Scheduled maintenance (`refresh_saved_jobs`, `score_boost`, `cleanup_expired`, `send_job_alerts`) |
| `/api/v1/search-history`, `/companies`, `/subscriptions`, `/audit` | Dedicated routers | Bearer JWT (company/audit write controls enforced) | Saved search history, company intelligence, plan state, audit trail |

---

## 2. Error & Validation Standards
- Validation errors use HTTP `422` via FastAPI/Pydantic v2 schemas (strict bounds on JD sizes `<= 25,000` chars on AI analysis schemas, passwords `8–72` bytes for bcrypt, upload `<= 10 MB` -> `413`).
- Cross-tenant object lookups always filter by `(id, user_id, is_deleted != True)` and return `404 Not Found` rather than leaking existence via `403`.
- Rate limiting protects `login`, `register`, `change-password`, `forgot-password`, `reset-password`, `verify-email`, and AI proxy routes (`Retry-After` returned on `429`).
