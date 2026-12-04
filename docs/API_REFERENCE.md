# API reference

Base path: `/api/v1`. Interactive OpenAPI: `/docs`, JSON: `/openapi.json`.

Authentication uses `Authorization: Bearer <access_token>`. Tokens are
short-lived (30 minutes by default). Refresh returns **501** by design.

## System

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/health` | no | Service and database health |
| GET | `/version` | no | Environment + deployed commit |

## Authentication

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/auth/register` | no | JSON `{email,password,full_name?}` → token |
| POST | `/auth/login` | no | Form `username`/`password` → token |
| POST | `/auth/refresh` | no | 501; re-authenticate |

Registration requires an 8+ character password and marks the account verified
(this deployment has no email delivery service).

## Users and profile

| Method | Path | Description |
|---|---|---|
| GET | `/users/me` | Current account |
| GET/PUT | `/users/me/profile` | Profile (404 until first PUT) |
| GET | `/users/me/preferences` | Candidate preferences |
| GET/POST | `/users/me/skills` | List/add skills |
| DELETE | `/users/me/skills/{id}` | Soft-delete a skill |
| GET/POST | `/users/me/work-experience` | List/add work history |
| DELETE | `/users/me/work-experience/{id}` | Soft-delete |
| GET/POST | `/users/me/education` | List/add education |
| GET/POST | `/users/me/certifications` | List/add certifications |

## Jobs

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/jobs?page=&page_size=` | yes | Paginated registry |
| GET | `/jobs/sources` | yes | Provider metadata |
| POST | `/jobs/discover` | yes | Pull live Arbeitnow/Remotive/Adzuna records |
| POST | `/jobs/search` | yes | Filter registry |
| GET | `/jobs/{id}` | yes | Job detail |
| GET | `/jobs/{id}/match` | yes | Compute/persist explainable match |
| POST | `/jobs/{id}/match/recompute` | yes | Recompute |
| POST | `/jobs` | admin | Create a job manually |
| POST | `/jobs/bulk` | admin | Bulk create |

`/jobs/discover` body:

```json
{"keywords":"Power BI","location":"Remote","sources":["arbeitnow","remotive"],"limit":50}
```

It returns `jobs`, `created`, `existing`, `unavailable` (per-provider reasons),
`sources` and `attribution`. It never fabricates records.

## Resumes

| Method | Path | Description |
|---|---|---|
| GET | `/resumes?is_master=true` | List master resumes |
| POST | `/resumes/upload` | Multipart `file` + `title`; PDF/DOCX/TXT ≤10 MB |
| GET | `/resumes/{id}` | Metadata |
| GET | `/resumes/{id}/download` | Original file, user-scoped |
| DELETE | `/resumes/{id}` | Soft delete |
| POST | `/resumes/{id}/optimize` | AI tailoring |
| POST | `/resumes/{id}/generate-version` | Store a version |

## Cover letters

| Method | Path | Description |
|---|---|---|
| GET | `/cover-letters/me` | Current user's letters |
| GET | `/cover-letters/{job_id}` | Letter for a job |
| POST | `/cover-letters` | Create/update |
| POST | `/cover-letters/{job_id}/generate` | Real AI generation |

## Applications

| Method | Path | Description |
|---|---|---|
| GET | `/applications?page=&page_size=` | User-scoped list |
| POST | `/applications` | Create; duplicate job → 409 |
| GET | `/applications/{id}` | Own record, else 404 |
| PUT | `/applications/{id}` | Status/notes/reviewed |
| PUT | `/applications/{id}/submit?confirm=true` | Record a human-confirmed submission |
| POST | `/applications/{id}/event` | Lifecycle event |

A submission is rejected with 409 unless `confirm=true` **and** the record is
marked reviewed. The API never submits to an employer.

## Analytics

`GET /analytics/dashboard?start_date=YYYY-MM-DD&end_date=YYYY-MM-DD`

Returns user-scoped application counts, status distribution, interviews,
rejections, application trends, match-score buckets and registry totals. Numbers
are derived from the database; there are no placeholders.

## AI

| Method | Path | Description |
|---|---|---|
| GET | `/ai/providers` | Registry + active provider metadata (no key) |
| GET | `/ai/status` | Reachability and installed models |
| GET | `/ai/models` | Server-allowlisted models |
| POST | `/ai/test` | One real tiny completion |
| POST | `/ai/chat/completions` | Bounded OpenAI-compatible proxy |

The proxy rejects untrusted upstream hosts, oversized bodies and models outside
`AI_ALLOWED_MODELS`.

## Errors

- `401` missing/invalid/expired JWT.
- `403` role/policy denial.
- `404` missing or not-owned resource (cross-account access is indistinguishable
  from missing).
- `409` duplicate application or missing human confirmation.
- `422` validation failure.
- `429` login throttle.
- `502/503` provider or upstream failure.
