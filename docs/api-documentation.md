# AI JobPilot Pro — API Contract

**Base URL:** `https://api.jobpilot-pro.example.com/v1`
**OpenAPI docs:** `/docs` (Swagger UI) · `/redoc` (ReDoc)

---

## 1. Auth

| Method | Path | Description |
|---|---|---|
| POST | `/auth/register` | Create account (email, password, name) |
| POST | `/auth/login` | Login → `{ access_token, refresh_token }` |
| POST | `/auth/refresh` | Rotate refresh token |
| POST | `/auth/forgot-password` | Send reset link |
| POST | `/auth/reset-password` | Reset with token |
| POST | `/auth/logout` | Invalidate refresh token |
| GET | `/auth/me` | Current user |

**Security:** `Bearer <access_token>` on all authenticated routes.

---

## 2. Users & Profiles

| Method | Path | Description |
|---|---|---|
| GET | `/users/me` | Current user |
| PATCH | `/users/me` | Update profile |
| GET | `/users/me/profile` | Master profile (composed from structured tables) |
| PATCH | `/users/me/profile` | Edit/approve master profile (never invent on save) |
| GET | `/users/me/preferences` | Job preferences |
| PATCH | `/users/me/preferences` | Update preferences |

---

## 3. Resumes

| Method | Path | Description |
|---|---|---|
| POST | `/resumes` | Upload resume (PDF/DOCX/TXT) → stored encrypted + parsed |
| GET | `/resumes` | User's resumes |
| GET | `/resumes/{id}` | Resume + parsed sections |
| PATCH | `/resumes/{id}` | Edit master resume |
| DELETE | `/resumes/{id}` | Delete (soft) |
| GET | `/resumes/{id}/versions` | Version history |
| POST | `/resumes/{id}/versions` | Generate tailored version for a job |
| GET | `/resumes/{id}/ats-report` | ATS optimization report (score + keyword coverage) |
| GET | `/resumes/{id}/versions/{vid}/download/docx` | Export DOCX |
| GET | `/resumes/{id}/versions/{vid}/download/pdf` | Export PDF |

---

## 4. Jobs & Discovery

| Method | Path | Description |
|---|---|---|
| GET | `/jobs` | List jobs (filters: title, company, location, remote, exp, salary, skills, tech, type, date, size, seniority) |
| GET | `/jobs/{id}` | Job detail |
| POST | `/jobs/{id}/save` | Save job |
| GET | `/jobs/saved` | Saved jobs |
| GET | `/jobs/discover` | Discovery summary + freshness |
| POST | `/jobs/ingest` | Trigger discovery (admin/scheduler) |
| GET | `/jobs/{id}/match` | Match score + breakdown |
| GET | `/matches` | User's matches (sorted) |
| GET | `/companies/{id}/jobs` | Company jobs |
| GET | `/companies` | Company research list |

**Query params (example):** `title=Power%20BI%20Lead&location=Gurgaon&min_salary=15&seniority=lead&sortBy=score`

---

## 5. Applications

| Method | Path | Description |
|---|---|---|
| GET | `/applications` | User's applications (filter by status) |
| GET | `/applications/{id}` | Application detail + events |
| POST | `/applications` | Create application record (job + resume + cover letter prep) |
| PATCH | `/applications/{id}` | Update status/notes (manual or verified integration) |
| GET | `/applications/{id}/events` | Event history |
| POST | `/applications/{id}/submit` | Submit (requires `SUBMISSION_AUTHORIZED`; idempotent via `X-Idempotency-Key`) |
| GET | `/applications/{id}/documents` | Attached documents |
| POST | `/applications/{id}/documents` | Upload document |

---

## 6. AI Engine

| Method | Path | Description |
|---|---|---|
| POST | `/ai/match` | Explainable match score |
| POST | `/ai/resume` | Tailor resume for a job |
| POST | `/ai/cover-letter` | Generate cover letter |
| POST | `/ai/screening` | Answer screening questions |
| POST | `/ai/interview-questions` | Generate interview questions |
| POST | `/ai/chat` | AI Career Assistant / Copilot |

**Payload example (match):**
```json
{ "job_id": "job_123", "user_id": "usr_456" }
```
**Response:** `{ "score": 82, "factors": { "skills": 25, "experience": 20, ... }, "missing_skills": [...], "rationale": "..." }`

**Pagination:** `limit` (default 20) + `offset`. **Cursor** for large lists. **Rate limits** via `X-RateLimit-*` headers.

---

## 7. Automation

| Method | Path | Description |
|---|---|---|
| GET | `/automation/tasks` | User's tasks |
| POST | `/automation/tasks` | Enqueue a task (scheduler drives most) |
| GET | `/automation/tasks/{id}` | Task detail + logs |
| POST | `/automation/tasks/{id}/retry` | Retry failed task |
| GET | `/automation/config` | Config (schedule, limits, cooldown) |
| PATCH | `/automation/config` | Update config |

---

## 8. Notifications

| Method | Path | Description |
|---|---|---|
| GET | `/notifications` | User's notifications |
| PATCH | `/notifications/{id}/read` | Mark read |
| GET | `/preferences/notifications` | Preference list |
| PATCH | `/preferences/notifications` | Update preferences |

---

## 9. Admin

*Access: `role == "admin"` only.*

| Method | Path | Description |
|---|---|---|
| GET | `/admin/stats` | Users, jobs, applications, AI usage, queue, errors |
| GET | `/admin/users` | List users |
| PATCH | `/admin/users/{id}` | Update user (promote/demote) |
| GET | `/admin/queue` | Background task queue monitor |
| GET | `/admin/logs?level=&since=` | System logs |
| GET | `/admin/storage` | Storage usage |
| GET | `/admin/alerts` | Failed tasks, rate-limit bursts |

---

## 10. Error Format

```json
{ "error": { "code": "RATE_LIMITED", "message": "Too many requests; retry in 60s", "retry_after": 60 } }
```
Codes: `VALIDATION_ERROR`, `AUTH_REQUIRED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT` (duplicate), `RATE_LIMITED`, `AI_UNAVAILABLE`, `CAPTCHA_REQUIRED`, `UNKNOWN`.

---

## 11. Data Retention

- `job_search_history`: 90 days.
- `automation_logs`: 180 days.
- `interview_records` / `applications`: permanent (with soft-delete + export).
- `ai_usage_logs`: 12 months (cost tracking).
- User-requested deletion: immediate purge of user data + object storage objects.
