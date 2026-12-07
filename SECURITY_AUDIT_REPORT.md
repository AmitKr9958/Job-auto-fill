# SECURITY AUDIT REPORT — JobPilot Pro

**Audit Date:** 2026-12-07 (IST)  
**Scope:** Backend FastAPI API, Authentication/JWT Session Management, Database Persistence, Encrypted Resume Artifacts, Chrome MV3 Extension, Frontend Security Headers, Dependency & Secret Scans

---

## 1. Security Verification Summary

| Control Domain | Verification Outcome | Evidence / Observed Behavior |
|---|---|---|
| **Authentication & JWT Validation** | **PASS** | Expired or tampered JWTs return `HTTP 401` and redirect UI to `/login?reason=expired`; tested via `test_sqli_expired_jwt_and_cross_user_idor_matrix` and E2E `expired_token_redirect_and_relogin` |
| **Global Session Revocation (`token_version`)** | **PASS** | Password change (`/api/v1/users/me/password` / settings `Update password`) and reset atomically increment `User.token_version` (`tv` JWT claim), causing previously valid tokens to return `HTTP 401` immediately |
| **Authorization / IDOR Isolation** | **PASS** | Cross-user `PATCH`/`DELETE` on interviews, `toggle`/`runs` on scheduled jobs, and `read` on notifications return `HTTP 404` (`test_sqli_expired_jwt_and_cross_user_idor_matrix`, `test_security_hardening.py`) |
| **SQL Injection Resistance** | **PASS** | Parameterized SQLAlchemy queries reject payload `' OR '1'='1; DROP TABLE users; --` on `POST /api/v1/jobs/search` (`0` rows returned; `GET /api/v1/jobs` still `total == 1`) |
| **Foreign Key & Transaction Rollback** | **PASS** | Invalid `job_id=987654321` triggers PostgreSQL `IntegrityError` and rolls back cleanly (`SELECT 1` succeeds immediately after; `sync_engine.dispose()` reconnect returns `200`) |
| **Resume Artifact Encryption at Rest** | **PASS** | Uploaded resume text files are stored encrypted on disk (`ENCRYPTED_ARTIFACTS_ON_DISK=1` verified during Playwright release gate E2E) |
| **Hosted AI Consent & Privacy** | **PASS** | Requests attempting hosted AI usage without `hosted_consent=true` fail closed (`HTTP 403`); OpenRouter free-tier filtering and `AI_LOG_CONTENT=False` enforced |
| **Human-in-the-Loop Submit Gate** | **PASS** | `Record submission` stays `disabled` prior to explicit user confirmation (`applications_reminder_interview_submit_gate_and_csv`), preventing accidental auto-submission |
| **Frontend Security Headers** | **PASS** | Live Vercel preview returns CSP (scoped to `https://jobpilot-pro-api-staging.onrender.com`), HSTS, `X-Frame-Options: DENY`, and `X-Content-Type-Options: nosniff` |
| **Secret Scan** | **PASS** | `git grep` secret scan across `backend`, `frontend`, `apps/extension`, and `.github` returned `SECRET_SCAN_EXIT=1` (`0` leaked credentials or keys) |
| **Backend Dependencies (`pip-audit --local`)** | **PASS** | `No known vulnerabilities found` |
| **Frontend Dependencies (`npm audit`)** | **PASS** | `found 0 vulnerabilities` (`409` packages audited) |
| **Extension Dependencies (`npm audit --audit-level=high`)** | **PASS** | `found 0 vulnerabilities` |

---

## 2. Accepted Residual Security & Infrastructure Risks

1. **In-Process Rate Limiter Fallback Without Redis:** Multi-worker distributed throttling and lock coordination require `REDIS_URL` in cloud staging/production; local/single-process fallback handles single-instance testing.
2. **Ephemeral Container Disk (`ARTIFACTS_DIR`):** Unless Render persistent disk or object storage is attached to `/app/data/artifacts`, container restarts erase locally stored `.enc` blobs.
3. **Broad Extension Host Permission (`<all_urls>`):** Retained deliberately to detect arbitrary employer career/ATS pages in Chrome MV3 while preserving manual user submission.
