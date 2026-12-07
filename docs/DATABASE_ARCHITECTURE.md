# JobPilot Pro — Database Architecture

**Engine:** PostgreSQL 17 (local/CI) & Neon Serverless PostgreSQL (staging)  
**ORM / Migrations:** SQLAlchemy 2 + Alembic (`backend/app/db/migrations/versions/`)

---

## 1. Migration Chain (Single Linear Head)

Migrations live in `backend/app/db/migrations/versions/`:
1. `3806ee51c4d5_create_initial_33_tables.py` — Baseline schema (`users`, `jobs`, `applications`, `resumes`, etc.)
2. `9f2c1a7d4b60_harden_match_uniqueness_and_indexes.py` — `(user_id, job_id)` uniqueness on `job_match_scores` & query indexes
3. `b7e4d2c901af_add_missing_timestamps.py` — Audit timestamps across tables
4. `c8e1f3a2d7b9_fix_match_job_id_index.py` — Composite index alignment
5. `d9a3c4e5f601_fix_application_job_uniqueness.py` — Per-user `(user_id, job_id)` uniqueness on `applications`
6. `f4b8d2e6c910_fix_saved_job_uniqueness.py` — Per-user `(user_id, job_id)` uniqueness on `saved_jobs`
7. `a1b2c3d4e5f6_security_scheduler_and_jobright_tables.py` — Adds `revoked_tokens`, `scheduled_jobs`, `scheduled_job_runs`, `recently_viewed_jobs`, `saved_searches` (plus `applications.reminder_*` & extended `user_integrations` columns; all 38 tables active)
8. `e3f7a9c1b204_add_token_version_and_match_weights.py` *(Active Head)* — Adds `users.token_version` (`INTEGER NOT NULL DEFAULT 1`) and `candidate_preferences.matching_weights_json` (`TEXT` / nullable) for global session invalidation and custom match weightings.

`CREATE_ALL_ON_START` defaults to `false`; schema ownership belongs strictly to Alembic.

---

## 2. Domain Table Groups

| Domain | Tables | Key Isolation & Uniqueness Keys |
|---|---|---|
| **Identity & Security** | `users`, `revoked_tokens` | `users.email` unique; `revoked_tokens.jti` unique + `expires_at`; `token_version` revokes all prior JWTs on password reset/change |
| **Candidate Profile** | `user_profiles`, `candidate_preferences`, `work_experience`, `education`, `skills`, `certifications` | Strictly scoped by `user_id`; soft-delete (`is_deleted`, `deleted_at`) preserved cleanly across reads |
| **Resumes & Letters** | `resumes`, `resume_sections`, `resume_versions`, `cover_letters` | `resumes.file_path` points to AES-256-GCM (`JPR1`) encrypted ciphertext; `resume_sections.content` and `user_profiles.bio_summary` hold parsed sections |
| **Shared Job Registry** | `companies`, `company_career_pages`, `job_sources`, `jobs`, `screening_questions` | Global registry deduplicated on `jobs.url` / `(source, extern_id)`; platform writes restricted to `admin`/`superadmin` or authenticated ingestion |
| **Per-User Intelligence** | `job_match_scores`, `saved_jobs`, `saved_searches`, `job_search_history`, `recently_viewed_jobs` | Strict per-user constraints (`(user_id, job_id)` unique on `job_match_scores` and `saved_jobs`) |
| **Application Pipeline** | `applications`, `application_documents`, `application_events`, `screening_answers`, `interview_records`, `interview_preparation` | Per-user `(user_id, job_id)` unique on `applications`; append-only `application_events` audit trail; explicit `submission_date` gate |
| **Automation & Telemetry** | `automation_tasks`, `automation_logs`, `scheduled_jobs`, `scheduled_job_runs`, `notifications`, `notification_preferences`, `user_integrations`, `subscriptions`, `audit_logs`, `ai_usage_logs` | `user_integrations` encrypts OAuth tokens via `OAUTH_ENCRYPTION_KEY`; `ai_usage_logs` meters token/latency without logging raw PII |

---

## 3. Data Integrity & Performance Practices

- **N+1 Prevention:** `application_list_by_user` and `job.list_jobs` use `joinedload(...)` + bounded offset (`page`/`page_size`) queries (`4` SQL queries/page verified under PostgreSQL 17).
- **Backup & Restore Integrity:** Verified with `pg_dump -Fc` -> `pg_restore` into clean database preserving identical row counts across tables.
- **CSV Formula Injection Protection:** Client-side CSV export (`frontend/src/app/applications/page.tsx`) neutralizes leading `=`, `+`, `-`, `@`, `\t`, and `\r` characters before serialization.
