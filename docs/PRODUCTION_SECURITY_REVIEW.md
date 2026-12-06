# JobPilot Pro — Production Security Review

**Repository:** `https://github.com/AmitKr9958/Job-auto-fill` (`feature/production-hardening`)  
**Review Scope:** Independent 5-domain security review across Backend/DB, Frontend/Connectivity, Chrome Extension/ATS, AI/Privacy, and Deployment/Release.

---

## 1. Security Controls Verified

1. **JWT & Authentication ([security.py](file:///C:/Users/amitk/jobpilot-pro/backend/app/core/security.py), [dependency.py](file:///C:/Users/amitk/jobpilot-pro/backend/app/core/dependency.py), [auth_router.py](file:///C:/Users/amitk/jobpilot-pro/backend/app/api/auth_router.py)):**
   - Fail-closed startup guard rejects missing/default/weak `SECRET_KEY` when `ENVIRONMENT=production` ([main.py](file:///C:/Users/amitk/jobpilot-pro/backend/app/main.py)).
   - Exact HS256 algorithm pinning rejecting `alg=none`, missing `exp`/`sub`/`type`/`jti`, and tampered signatures.
   - Active JTI revocation via `revoked_tokens` table + optional Redis blocklist; `/change-password` immediately revokes caller's current token and issues a rotated token; `/logout` revokes active token.
   - `get_current_user` requires `is_email_verified`; `EMAIL_VERIFICATION_REQUIRED=true` in deployed env without SMTP fails closed (`503`).
   - Endpoint-scoped rate limiting (`login`, `register`, `change-password`, `forgot-password`, `reset-password`, `verify-email`) with O(1) flood-key eviction preserving active buckets cleanly.
   - Note on remaining Medium defense-in-depth: password reset/change revokes the presenting JTI; full global invalidation of sibling prior sessions before expiry (`tokens_valid_after` column + migration) is deferred to a follow-up schema revision.
2. **AES-256-GCM Encryption at Rest ([encryption.py](file:///C:/Users/amitk/jobpilot-pro/backend/app/core/encryption.py)):**
   - Dedicated independent keys (`RESUME_ENCRYPTION_KEY != OAUTH_ENCRYPTION_KEY != SECRET_KEY`), unique per-encryption nonces, user/entity AAD binding (`JPR1` binary format for resumes; `enc:v1:<kid>:<nonce>:<ct>` for OAuth secrets), `*_PREVIOUS_KEYS` rotation support.
   - Plaintext upload files are parsed in memory and encrypted prior to `0600` atomic write inside `0700` artifacts directory; `AppData` / database logs store no plaintext secrets.
3. **Upload, SSRF, & Ownership Isolation ([resume_router.py](file:///C:/Users/amitk/jobpilot-pro/backend/app/api/resume_router.py), [ai_providers.py](file:///C:/Users/amitk/jobpilot-pro/backend/app/services/ai_providers.py)):**
   - Magic bytes, DOCX ZIP streamed decompressed size cap (`MAX_DOCX_TOTAL_BYTES`), UTF-16LE/BE + raw entity XXE guard, path-traversal confinement (`_safe_artifact_path`), and ownership scoping across resumes, jobs/saved-jobs, applications, interviews, cover letters, screening answers, search history, integrations, and scheduled jobs.
   - Upstream AI SSRF allowlist (`is_trusted_destination`) blocks cloud metadata/unlisted hosts before any outbound request.
4. **Hosted AI Consent & OpenRouter Free Guard ([ai_providers.py](file:///C:/Users/amitk/jobpilot-pro/backend/app/services/ai_providers.py), [ai_proxy_router.py](file:///C:/Users/amitk/jobpilot-pro/backend/app/api/ai_proxy_router.py)):**
   - `enforce_hosted_consent(hosted_consent)` returns HTTP `403` whenever a non-loopback AI provider is active without explicit opt-in across `/api/v1/ai/analyze-job`, `/skills-gap`, `/interview-prep`, `/career-assistant`, `/chat/completions`, `/resumes/{id}/optimize`, `/cover-letters/{id}/generate`, and `/screening/{id}/draft-answers`.
   - `validate_openrouter_model` rejects OpenRouter models lacking the `:free` suffix.
   - Loopback Ollama Companion ([companion.py](file:///C:/Users/amitk/jobpilot-pro/backend/app/companion.py)) enforces `127.0.0.1` bind, exact Origin/Host checks (`403`), Bearer token (`401`), allowed-model filtering (`400`), PNA headers, and `Cache-Control: no-store`.
5. **Frontend & Chrome Extension Security ([next.config.js](file:///C:/Users/amitk/jobpilot-pro/frontend/next.config.js), [api.ts](file:///C:/Users/amitk/jobpilot-pro/frontend/src/lib/api.ts), [background.ts](file:///C:/Users/amitk/jobpilot-pro/apps/extension/src/background/background.ts)):**
   - Fail-closed Next.js build guard rejects missing, path-suffixed (`/api/v1`), or loopback `NEXT_PUBLIC_API_URL` without explicit dev flag; production CSP excludes `:8000`.
   - Protected frontend routes mount data fetches strictly inside `<AppShell>` after auth check; concurrent-401 `?reason=expired` redirect race resolved cleanly.
   - Chrome MV3 extension uses `chrome.storage.local` only (zero `storage.sync` reads/writes), `isExtensionUiSender` guards on privileged AI config/credential/data handlers, `assertSafeBackendUrl` on model discovery, sensitive-field blocking across both Universal Engine and legacy `form-fields.ts`, and `0` automatic `.submit()` calls.

---

## 2. Dependency & Static Scan Results

- `backend` (`python -m pip_audit`): **0 vulnerabilities** (`PIP_AUDIT_EXIT=0`).
- `frontend` (`npm audit --audit-level=high`): **0 vulnerabilities** (`FE_NPM_AUDIT_EXIT=0`).
- `apps/extension` (`npm audit --audit-level=high`): **0 vulnerabilities** (`EXT_NPM_AUDIT_EXIT=0`).
- Static secret scan across modified/new repository files: **0 leaked secrets, private keys, or DB passwords**.
