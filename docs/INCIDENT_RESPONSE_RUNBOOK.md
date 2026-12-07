# JobPilot Pro — Incident Response Runbook

## 1. Severity Classification
- **SEV-1 (Critical):** Suspected secret/key exposure (`SECRET_KEY`, `RESUME_ENCRYPTION_KEY`, `OAUTH_ENCRYPTION_KEY`, `DATABASE_URL`, `AI_API_KEY`), cross-user data leak, unintended external submission, or complete production outage.
- **SEV-2 (High):** Auth/session outage, Render `/api/v1/ready` returning `503`, resume download decryption failure (`500`), or unconsented hosted AI egress.
- **SEV-3 (Medium/Low):** Degraded AI provider response time, public job source outage (`unavailable`), or non-blocking UI defects.

---

## 2. Immediate Containment & Triage
1. **Correlate Logs:** Capture `X-Request-ID` from client responses (`backend/app/main.py`) and filter Render/server logs for `request_id=<id>`. Do **NOT** log or inspect raw JWTs, passwords, or `.enc` files.
2. **If Auth/JWT Compromise Suspected:**
   - Rotate `SECRET_KEY` (forces immediate invalidation of all active JWTs across all users; consider user re-login impact).
   - Enable `REDIS_URL` if shared JTI revocation across workers is degraded.
3. **If Encryption Key Exposure Suspected:**
   - Generate a new `>= 32`-char cryptographically random key, prepend the compromised key to `RESUME_PREVIOUS_KEYS` or `OAUTH_PREVIOUS_KEYS`, deploy, run `backend/app/services/encryption_migration.py` to re-encrypt all blobs/rows under the new primary key, then remove the old key.
4. **If Unwanted AI Provider Egress / Quota Abuse Suspected:**
   - Verify `AI_PROVIDER`, `AI_BASE_URL`, `AI_ALLOWED_MODELS`, and `AI_PROXY_ALLOWED_HOSTS`. Set `AI_PROVIDER=ollama` / remove `AI_API_KEY` on server to halt hosted AI egress immediately.
5. **If Render Health/Readiness Degraded (`503` / Timeout):**
   - Check `/api/v1/ready` and `/api/v1/health` separately to isolate process crash vs PostgreSQL connectivity outage (`connect_timeout=10s`), check Render persistent disk mount (`/app/data/artifacts`), and restore from previous green deploy if code regression.
6. **If Job Application Automation Safety Violation Reported:**
   - Disable affected release build immediately and preserve browser console, `workflow` storage state, and `/applications/{id}/events` audit logs before remediation.
