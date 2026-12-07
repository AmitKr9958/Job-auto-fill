# JobPilot Pro — Database & Data Protection Verification

**Database Engine Tested:** PostgreSQL 17 (`127.0.0.1:5432`)  
**Alembic Head Revision:** `a1b2c3d4e5f6` (`a1b2c3d4e5f6_security_scheduler_and_jobright_tables`, single head)  
**Verified Schema Size:** `39` public tables  

---

## 1. Migration & DSN Hardening
- **Single-Head Alembic History:** `3806ee51c4d5` → `b7e4d2c901af` → `9f2c1a7d4b60` → `c8e1f3a2d7b9` → `d9a3c4e5f601` → `f4b8d2e6c910` → `a1b2c3d4e5f6 (head)`.
- **Verified Clean Upgrade/Downgrade Cycle (`jobpilot_mig_test`):**
  - `alembic -c alembic.ini upgrade head` → `PASS`
  - `alembic -c alembic.ini downgrade f4b8d2e6c910` → `PASS`
  - `alembic -c alembic.ini upgrade head` → `PASS`
  - (`f4b8d2e6c910` intentionally blocks downward rollback past itself via `RuntimeError` to preserve per-user `saved_jobs` composite uniqueness.)
- **DSN & Socket Timeout Fixes ([session.py](file:///C:/Users/amitk/jobpilot-pro/backend/app/db/session.py), [env.py](file:///C:/Users/amitk/jobpilot-pro/backend/app/db/migrations/env.py)):**
  - Normalized both `postgres://` and bare `postgresql://` DSNs into `postgresql+psycopg2://` (and `postgresql+asyncpg://` for async engine) so standard Neon/Render URLs do not fail importing `psycopg` (v3).
  - Enforced `connect_timeout=10` and `pool_pre_ping=True` (`pool_recycle=3600`) across app engines and online Alembic migrations.
- **N+1 Query Elimination ([job.py](file:///C:/Users/amitk/jobpilot-pro/backend/app/services/job.py), [system_services.py](file:///C:/Users/amitk/jobpilot-pro/backend/app/services/system_services.py), routers):**
  - Added `joinedload` eager loading on `Job.company`, `Application.job -> Company`, `RecentlyViewedJob.job -> Company`, and `SavedJob.job -> Company`.
  - Measured SQLAlchemy cursor executions on PostgreSQL `jobpilot_mig_test`: `GET /api/v1/jobs?page=1&page_size=25` executed **`4` SQL queries**; `GET /api/v1/applications?page=1&page_size=50` executed **`4` SQL queries** (`O(1)` per page).

---

## 2. Backup & Restore Verification (`pg_dump` / `pg_restore`)
Executed against disposable local PostgreSQL 17 databases (`jobpilot_mig_test` → `jobpilot_restore_test`, then dropped cleanly):
- **`pg_dump -Fc`:** `196,981` bytes dumped in `3,448.24 ms`.
- **`pg_restore --no-owner --no-privileges`:** Restored into fresh database `jobpilot_restore_test` in `2,115.17 ms`.
- **Parity Verification:** Table count (`39`) and row counts (`users: 41`, `jobs: 11`, `applications: 5`, `scheduled_jobs: 10`) matched identically between source and restored DB.

---

## 3. Encryption at Rest & Data Isolation
- **Resumes ([encryption.py](file:///C:/Users/amitk/jobpilot-pro/backend/app/core/encryption.py), [resume_router.py](file:///C:/Users/amitk/jobpilot-pro/backend/app/api/resume_router.py)):**
  - Uploaded blobs validated in memory (MIME/magic bytes, ZIP-bomb byte cap, XML XXE entity rejection) and AES-256-GCM encrypted (`JPR1` binary framing, per-user AAD, atomic `0600` persistence).
  - Verified live `JPR1` `.enc` file on disk in Phase 5 E2E (plaintext candidate name absent from ciphertext); `1.5 MB` upload + encrypt took `863.17 ms`, `1.5 MB` decrypt + download took `91.37 ms`; `>10 MB` payload rejected (`HTTP 413`).
  - Cross-user `GET /api/v1/resumes/1/download` rejected (`HTTP 404`).
- **OAuth Tokens:** Encrypted via `enc:v1:<kid>:<nonce>:<ct>` with per-user/platform/field AAD; fail-closed in deployed mode when plaintext encountered.
- **Keyring Rotation & Fail-Closed Guard:** Startup validates non-empty 32+ char keys, distinct domains (`RESUME_ENCRYPTION_KEY != OAUTH_ENCRYPTION_KEY != SECRET_KEY`), and supports `*_PREVIOUS_KEYS` with re-encryption helper ([encryption_migration.py](file:///C:/Users/amitk/jobpilot-pro/backend/app/services/encryption_migration.py)).
- **Documented Data Durability Caveats:**
  1. `render.yaml` (`plan: free`) currently omits a persistent disk mount for `/app/data/artifacts`; deploying encrypted uploads to Render without attaching a persistent disk loses `.enc` blobs across container restarts (while DB metadata stays in Postgres).
  2. Parsed fields stored in DB columns (`UserProfile`, `ResumeSection`, `CoverLetter`) are tenant-isolated by `user_id` and TLS/DB-at-rest encrypted, rather than column-level app encrypted; legacy pre-encryption `.enc` fallback still permits unencrypted disk files when upgrading from pre-hardening local data.
