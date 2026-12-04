# Architecture

## Components

| Component | Technology | Responsibility |
|---|---|---|
| Dashboard | Next.js 16.5 App Router, React 19, Tailwind 4 | Auth UI, jobs, resume studio, applications, analytics, AI settings |
| API | FastAPI, Pydantic 2, SQLAlchemy 2, Alembic | Authentication, domain rules, validation, persistence, AI proxy |
| Database | PostgreSQL (Neon in deployment; local PostgreSQL for development) | Users, profiles, resumes, jobs, matches, applications, usage logs |
| Extension | Chrome Manifest V3, TypeScript, esbuild | Page detection, field classification, autofill, answer library, no auto-submit |
| AI | OpenAI-compatible provider, local Ollama first | Chat, cover letters, resume tailoring, screening drafts |

## Request flow

```
Browser (Next.js)
  │  fetch with Bearer JWT (sessionStorage)
  ▼
FastAPI /api/v1/*
  │  get_db() → SQLAlchemy Session
  ▼
PostgreSQL
```

The frontend never talks to PostgreSQL. It only knows `NEXT_PUBLIC_API_URL`.
Backend secrets and provider keys never reach the browser.

## Authentication and isolation

- `POST /api/v1/auth/register` creates a user, sets `is_email_verified=true`
  (there is no email delivery service in this deployment), and returns an
  access token.
- `POST /api/v1/auth/login` accepts OAuth2 form data, applies an in-process
  failure throttle (8 failures / 5 minutes / email+IP), and returns a JWT.
- `POST /api/v1/auth/refresh` intentionally returns **501**: stateless refresh
  tokens cannot be revoked, so re-authentication is required until a revocable
  token store exists.
- Every user-owned table is queried with `user_id = current_user.id`.
  Cross-account application access returns 404, not another user's data.
- Platform-wide job writes require an `admin`/`superadmin` role. Normal users
  can read the shared job registry and create their own matches/applications.
- There is no `/api/v1/users` collection endpoint; listing all users is not
  exposed.

## Job data

`jobs.url` is the canonical deduplication key. External records retain their
original source URL and source label.

Adapters live in `backend/app/services/job_sources.py`:

- **Arbeitnow** — public job-board API, Europe-heavy, remote roles included.
- **Remotive** — public remote-jobs API.
- **Adzuna** — optional, requires a free developer app ID/key; India (`in`)
  country search is implemented.

The API returns an `unavailable` list when a provider is unreachable or lacks
credentials. It never substitutes synthetic records for live results.

## Matching

`backend/app/services/match.py` is deterministic and explainable. Weights sum
to 1.0 across skills, experience, responsibilities, designation, industry,
location, compensation, career growth and education. The API exposes both the
nested subscores and the top-level percentage.

Uniqueness is `(user_id, job_id)`: every user can score the same job without
overwriting another account's score.

## AI layer

`backend/app/services/ai.py` speaks the OpenAI-compatible
`/chat/completions` protocol. `backend/app/services/ai_providers.py` holds
provider metadata and reports the active configuration without exposing keys.

Priority is explicit, never automatic:

1. Local Ollama (`AI_PROVIDER=ollama`) — default.
2. A hosted provider explicitly configured by the operator (Groq, OpenRouter
   free models, Gemini free tier, or another OpenAI-compatible endpoint).
3. Deterministic template fallback for generation features when the provider
   is unavailable (`AI_FALLBACK_MODE=template`, the default).
4. If no free provider is available, the UI shows an error/unavailable state.

There is no code path that silently selects a paid model or key.

## Resume flow

1. Upload is limited to 10 MB and PDF/DOCX/TXT.
2. Extension and magic bytes are validated (`%PDF`, DOCX zip with
   `word/document.xml`, UTF-8 text without NULs).
3. The file is stored under `ARTIFACTS_DIR/resumes/<user_id>/<uuid>.<ext>`.
4. Parsed sections are stored in `resume_sections`.
5. Parsed name/contact/headline/summary update the profile only when present.
6. Download is user-scoped and path-checked against the user's artifact root.

## Extension

The extension runs as MV3 with a background service worker, content scripts,
popup, side panel and AI settings page. It reads/writes `chrome.storage`, detects
fields with `data-jobpilot-field-id`, fills only user-approved mappings, and
requires a workflow authorization flag before submission. It does not bypass
CAPTCHAs, auth walls or site protections.

## Observability

- `/api/v1/health` reports database reachability and uptime.
- `/api/v1/version` reports environment and the deployed commit from
  `RENDER_GIT_COMMIT` / `VERCEL_GIT_COMMIT_SHA` / `GIT_COMMIT`.
- Structured Uvicorn/application logs; SQL echo is enabled only in
  `ENVIRONMENT=development`.
- AI usage rows record provider, model, tokens and latency; prompt/response
  text is blank unless `AI_LOG_CONTENT=true`.
