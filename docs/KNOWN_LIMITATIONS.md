# JobPilot Pro — Known Limitations & Accepted Risks

1. **Render Staging Synchronization Requires Dashboard Action (`srv-dc9ea4rm8hqs7394h6gg`):**
   - After serving pre-push commit `ea9eae97dd06ca7c24418f91d9de07494e1023a5`, Render staging timed out (`0` bytes received over `15s–110s` HTTPS probes through 2026-12-07). Because Render credentials, Render CLI, and Render MCP access are absent in this environment, deploying the hardened branch (`alembic upgrade head` to `e3f7a9c1b204`) and confirming `SECRET_KEY`, `RESUME_ENCRYPTION_KEY`, `OAUTH_ENCRYPTION_KEY`, `DATABASE_URL`, and `BACKEND_CORS_ORIGINS` requires operator action in the Render dashboard.
2. **Vercel Preview Access Control (`job-auto-fill-frontend`):**
   - `job-auto-fill-frontend` has `ssoProtection.enabled: true` (`all_except_custom_domains`), requiring Vercel team sign-in for unauthenticated browser tests against the preview domain. (`jobpilot-pro.vercel.app` is a separate unrelated application and remains untouched.)
3. **Ephemeral Container Disk for Encrypted Resumes (`ARTIFACTS_DIR`):**
   - `backend/Dockerfile` stores encrypted `.enc` resume blobs under `/app/data/artifacts` inside the container filesystem. On ephemeral hosts like Render Free tier, container restarts or redeploys clear local disk unless a persistent volume is mounted (or object storage is added in a future release).
4. **Redis Not Running Locally (In-Memory Fallback Active):**
   - Local verification runs without a live Redis daemon, exercising the in-process fixed-window/token-revocation fallback (`revoked_tokens` DB persistence + per-process rate limiter). Multi-worker distributed rate limiting requires provisioning `REDIS_URL` in staging/production.
5. **Global Session Revocation Implemented via `token_version` (`e3f7a9c1b204`):**
   - Access tokens (`tv` claim) and password-reset tokens validate `User.token_version` on every request; `change_password` and `reset_password` atomically increment `token_version`, revoking all previously issued sessions immediately. Single-session `/auth/logout` continues to use `revoked_tokens` JTI blacklisting.
6. **CPU-Only Ollama Inference Latency:**
   - Cold loading `qwen2.5:3b`, `qwen3.5:2b`, or `qwen3.5:4b` on a CPU-only machine can take ~1–4+ minutes (`test_ai_live.py` skipped by default unless `RUN_AI_LIVE=1`). Render containers also cannot reach a developer's local `127.0.0.1:11434` Ollama instance directly.
7. **ATS Adapter Coverage & Extension `<all_urls>` Permission:**
   - Universal autofill and multi-step detection were verified against synthetic DOM fixtures (`unit.mjs` `9/9`, `unit-universal-engine.mjs` `6/6`, `run-chrome-cdp.mjs` `19 PASS, 0 FAIL, 1 BLOCKED` [Screening AI opt-in env unset]), not live third-party vendor portals. Vendor boards remain tiered (`verified` on tested fixtures vs `partially_verified` / `experimental` / `unsupported` on LinkedIn Easy Apply). Broad `<all_urls>` permission is retained solely to detect arbitrary career pages; final submission always remains manual.
8. **Pre-existing Local Files & Dev-Only ESLint Dependency Advisory:**
   - `frontend` `npm run lint` enforces `eslint . --max-warnings=0 && tsc --noEmit` (`eslint-config-next@16.5.0` + `eslint-plugin-jsx-a11y@6.10.2`), leaving `2` low-severity dev-only advisories in `@eslint/plugin-kit <0.3.4` (`0` high/critical vulnerabilities). `infra/docker-compose.yml` was not rebuilt locally (focused on Render + Vercel cloud targets). Pre-existing untracked scratch files (`tmp/`, `scripts/qa_*`, `scripts/route_diff.py`) remain preserved untouched outside Git commits.
