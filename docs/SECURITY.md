# Security Architecture & Hardening

## Verified Controls (2026-12-05)

1. **Fail-Closed Secrets & Production Boot Checks (`backend/app/main.py`):**
   - Rejects weak/default `SECRET_KEY` (`<32` chars or template placeholder) when `ENVIRONMENT=production`.
   - Rejects wildcard `BACKEND_CORS_ORIGINS` (`*`) in production; allows explicit origins only, including `http://localhost:3000` and `http://127.0.0.1:3000` for local development.
2. **Authentication, Rate Limiting & Password Safety:**
   - JWT verification pins allowed symmetric HMAC algorithms (`HS256` / configured `ALGORITHM`) and rejects `alg=none` or unexpected algorithms; `POST /api/v1/auth/logout` revokes tokens via persistent `revoked_tokens` JTI blocklist (+ optional Redis); `POST /api/v1/auth/change-password`, `forgot-password`, `reset-password`, and `verify-email` implemented; SMTP fails honestly with HTTP `503` when unconfigured.
   - Passwords bounded to `<=72` UTF-8 bytes in `UserCreate` and `UserUpdate` (`422` validation error instead of bcrypt `500`).
   - Login throttle (`backend/app/core/rate_limit.py`) extracts the right-most trusted proxy hop, supports shared Redis storage when configured (reporting `"redis"` vs single-process `"memory"` in `/api/v1/health`), uses O(1)-amortized pruning to resist 10k+ flood keys without evicting victim buckets, and enforces per-email caps.
   - Browser auth stores access tokens in `sessionStorage` (`jobpilot_access_token`), not `localStorage`, and `Cache-Control: no-store` is enforced on sensitive API routes.
3. **Encryption at Rest & Cross-User Isolation:**
   - Uploaded resumes are encrypted before atomic binary `0600` (`0700` dir) storage using AES-256-GCM (`JPR1` format, unique 96-bit nonce, per-user AAD binding) via dedicated `RESUME_ENCRYPTION_KEY`, with ownership checks before in-memory decryption and safe key-rotation CLI (`backend/app/services/encryption_migration.py`).
   - OAuth `access_token`, `refresh_token`, and `credentials_json` are encrypted at rest via `OAUTH_ENCRYPTION_KEY` (`enc:v1` format) and never equal `SECRET_KEY`.
   - Production startup fails closed when `SECRET_KEY`, `RESUME_ENCRYPTION_KEY`, or `OAUTH_ENCRYPTION_KEY` is missing, weak, or shared.
   - Resumes, saved jobs, applications, cover letters, screening answers, saved searches, and interviews are strictly scoped by `current_user.id` (`403`/`404` on cross-user access, verified in PostgreSQL integration and E2E tests).
4. **Chrome Extension Privacy & Safety:**
   - All extension profile, resume, job, application, and credential data are stored strictly in `chrome.storage.local` (never `chrome.storage.sync`), with explicit JSON export and full local delete controls.
   - Sensitive fields (work authorization, visa, EEO, demographic, government ID, financial) require explicit per-field user opt-in; final submission never executes automatically.
4. **Input & Document Validation:**
   - Resume uploads validate extensions (`pdf`, `docx`, `txt`), magic bytes, UTF-8 text, ZIP-bomb bounds, and reject XML `<!DOCTYPE` / `<!ENTITY` entities (XXE protection verified).
   - `http://` / `https://` scheme validation rejects `javascript:` XSS URLs on jobs and applications.
5. **Subscription & AI Cost Safety:**
   - Non-admin users cannot self-upgrade to paid subscription tiers (`403` enforced).
   - OpenRouter models without the `:free` suffix are rejected by `is_trusted_destination()` (`ai_providers.py`) and extension `ai-router.ts` when `allowPaid` is false.
6. **Local Companion Bridge (`backend/app/companion.py`):**
   - Binds to `127.0.0.1:11435` only, requires Bearer token (`~/.jobpilot-companion-token`), enforces strict origin allowlist (`403` on untrusted origins), and logs zero prompt/resume text.
7. **Zero-Auto-Submit Guarantee:**
   - Neither backend automation nor Chrome extension autofill submits applications without explicit human confirmation.

## Vulnerability & Static Scans (2026-12-05)

- `pip-audit`: `0` known vulnerabilities.
- `frontend` `npm audit --audit-level=high`: `0` vulnerabilities.
- `apps/extension` `npm audit --audit-level=high`: `0` vulnerabilities (`setimmediate` transitive polyfill aliased to `safe-setimmediate.js` without `new Function`).
- Static sink & secret regex scan (`backend/app`, `frontend/src`, `apps/extension/src`): `0` live `eval`/`new Function`/`innerHTML`/`dangerouslySetInnerHTML`, `0` hardcoded API keys.
