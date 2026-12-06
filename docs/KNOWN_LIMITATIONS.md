# JobPilot Pro — Known Limitations & Accepted Risks

1. **Render Staging Synchronization Requires Dashboard Action (`srv-dc9ea4rm8hqs7394h6gg`):**
   - After serving pre-push commit `ea9eae97dd06ca7c24418f91d9de07494e1023a5`, Render staging timed out (`0` bytes received over `110s` HTTP probes on 2026-12-06). Because Render credentials/MCP access are absent in this environment, deploying the hardened branch and confirming `SECRET_KEY`, `RESUME_ENCRYPTION_KEY`, `OAUTH_ENCRYPTION_KEY`, `DATABASE_URL`, and `BACKEND_CORS_ORIGINS` requires operator action in the Render dashboard.
2. **Vercel Preview Access Control (`job-auto-fill-frontend`):**
   - `job-auto-fill-frontend` has `ssoProtection.enabled: true` (`all_except_custom_domains`), requiring Vercel team sign-in for unauthenticated browser tests against the preview domain. (`jobpilot-pro.vercel.app` is a separate unrelated application and remains untouched.)
3. **Ephemeral Container Disk for Encrypted Resumes (`ARTIFACTS_DIR`):**
   - `backend/Dockerfile` stores encrypted `.enc` resume blobs under `/app/data/artifacts` inside the container filesystem. On ephemeral hosts like Render Free tier, container restarts or redeploys clear local disk unless a persistent volume is mounted (or object storage is added in a future release).
4. **Redis Not Running Locally (In-Memory Fallback Exercised):**
   - The 4 optional Redis integration tests skipped because no local Redis daemon was present; distributed multi-worker rate limiting and JTI blocklist sharing require provisioning `REDIS_URL` in staging/production.
5. **Global Session Revocation Across Password Change/Reset (Medium Defense-in-Depth):**
   - Password change/reset revokes the single presented token JTI; sibling prior access tokens remain valid until natural 30-minute `exp` unless a future `tokens_valid_after` timestamp column is added to `users`.
6. **CPU-Only Ollama Inference Latency:**
   - Cold loading `qwen2.5:3b`, `qwen3.5:2b`, or `qwen3.5:4b` on a CPU-only 12 GB machine can take ~1–4+ minutes (`qwen3.5:0.8b` with `think: false` completes in ~20–77s). Render containers also cannot reach a developer's local `127.0.0.1:11434` Ollama instance directly.
7. **ATS Adapter Coverage & Extension `<all_urls>` Permission:**
   - Universal autofill and DOM state verification were tested against synthetic HTML fixtures (`19 PASS, 0 FAIL, 1 BLOCKED` [Screening AI opt-in env unset]), not live third-party vendor portals. Adapters tested solely via fixture scan counts (`lever`, `smartrecruiters`, `jobvite`, `bamboohr`, `workable`) remain `partially_verified`, `jazzhr`/`recruitee`/`breezy`/`adp`/`ukg`/`naukri`/`foundit` are `experimental`, and LinkedIn Easy Apply is `unsupported`. Broad `<all_urls>` permission is retained solely to detect arbitrary career pages; final submission always remains manual.
8. **Frontend `npm run lint` Scope & Unrelated Repo Files:**
   - `frontend` `npm run lint` runs TypeScript (`tsc --noEmit`), not ESLint rules. Pre-existing untracked scratch files (`tmp/`, `scripts/qa_*`, `scripts/route_diff.py`) remain ignored/preserved untouched in the local working directory.
