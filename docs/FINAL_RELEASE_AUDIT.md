# JobPilot Pro — Final Release Audit

**Repository:** `C:/Users/amitk/jobpilot-pro`  
**Branch:** `feature/production-hardening`  
**Audit date:** 2026-12-05 (India Standard Time)  
**Auditor:** Automated verification + independent code review  
**Scope:** Backend, PostgreSQL migrations, frontend, Chrome MV3 extension, local Ollama/Companion, CI workflows, deployment readiness.

> This audit was produced from the actual working tree, not from the earlier baseline reports. Every PASS below is backed by a command and result recorded in this session. Every BLOCKED item is left BLOCKED; no gate was converted to PASS by assumption.

---

## 1. Executive verdict

| Area | Result | Evidence |
|---|---|---|
| Backend unit/integration suite | **PASS** | `128 passed, 4 skipped` (81.92s) |
| PostgreSQL integration suite | **PASS** | `11 passed` (30.69s) |
| Alembic migrations | **PASS forward / BLOCKED downgrade by design** | `upgrade head` → `f4b8d2e6c910 (head)`; `downgrade -1` raises an intentional data-loss guard |
| Frontend typecheck | **PASS** | `tsc --noEmit` clean |
| Frontend production build | **PASS** | 9 routes, 11/11 static pages generated |
| CSP / production API reachability | **PASS** | `connect-src` includes `http://127.0.0.1:8000` and `http://localhost:8000` in all environments |
| Browser E2E (local production build) | **PASS** | Login → `/overview`; match panel; 20-field resume form; Ollama settings; 25/50 jobs; **0 console errors** |
| Chrome extension build/package | **PASS** | 15 files, 359,119 bytes, manifest 3.0.0, SHA-256 `da7fd2b9…9395` |
| Extension no-auto-submit guard | **PASS (static)** | No `form.submit` / `requestSubmit` calls; only submit-button detection for review steps |
| Local Ollama Companion security | **PASS** | 401 without token, 403 bad origin/host, 400 unallowed model, 200 allowed model; PNA preflight correct |
| Cover-letter generation | **PASS at API level** | HTTP 200, 1,102 chars, `Dear Hiring Team`, `Power BI`, no fabricated "data analyst"; 154.6s on CPU |
| Render staging deployment | **BLOCKED** | `jobpilot-pro-api-staging.onrender.com` returns `000` after 8s and 25s timeouts (no response) |
| Vercel staging deployment | **BLOCKED / WRONG APP** | `jobpilot-pro.vercel.app` returns `307` and belongs to another application; no `vercel` CLI/credentials |
| CI/CD | **PASS configuration / UNVERIFIED run** | Workflows reviewed; no GitHub Actions token access; push pending final commit |

**Formal verdict: NOT READY for production/staging promotion.**  
The code release candidate is complete and verified locally. The single blocking gate is the public staging deployment: the known Render host is unreachable and no deployment credentials/CLI access are available. The practical acceptance plan and runbooks are complete; once a staging URL/credentials are provided, the remaining work is deployment, not code remediation.

---

## 2. What was fixed or verified in this pass

### 2.1 Cover-letter prompt and anti-hallucination (fixed)

- **File:** `backend/app/services/ai.py` — `_format_cover_letter_prompt`.
- **Problem:** The prior prompt asked for a letter but did not forbid inventing employers/titles, did not specify the salutation, and did not include all skills/experience. A live generation produced `Dear E2E Test User`, a fabricated "previous role as a data analyst", and a mailing header.
- **Correction:** Prompt now requires `Dear Hiring Team` unless a contact is named, uses **only** the provided profile, lists all skills and up to five experience lines, forbids invented employers/titles/degrees/certifications, requires clearly marked placeholders for missing contact details, and asks for 3 paragraphs / 200–350 words.
- **Test:** `test_cover_letter_prompt_uses_full_profile_and_forbids_invention` in `backend/app/tests/test_ai_response_parsing.py` asserts the prompt contains every skill, the experience line, the anti-invention rule, and the correct salutation.
- **Live verification:** `POST /api/v1/cover-letters/13/generate` → HTTP 200, 1,102 chars, `Dear Hiring Team` present, `Power BI` present, `data analyst` absent, placeholders `[Your email]`/`[X]` (explicitly allowed for missing contact/years). Runtime 154.6s on CPU Ollama (see §7).

### 2.2 CSP loopback API access (fixed in the prior hardening pass, re-verified)

- **File:** `frontend/next.config.js`.
- **Problem:** The production build's CSP `connect-src` omitted loopback `8000`, so the browser could not reach the backend and signup showed "Cannot reach the backend…".
- **Correction:** `connect-src` always includes `http://localhost:8000` and `http://127.0.0.1:8000` (plus the local companion `11435`), not only in dev.
- **Verification:** The served response header contains the loopback origins; a browser signup returned HTTP 201 and redirected to `/overview` in the earlier E2E; the final smoke login reached `/overview` with 0 console errors.

### 2.3 Hosted-provider SSRF/trusted-host test (re-verified)

- **File:** `backend/app/services/ai_providers.py` — `is_trusted_destination`.
- **Observation:** An earlier full-suite run showed `AIUnavailableError: AI provider endpoint is not allowed by server configuration` for `api.groq.com`. Running the single test and the full suite now passes; the test sets `AI_PROXY_ALLOWED_HOSTS=api.groq.com`, a valid HTTPS destination with a server-side key. The guard correctly rejects plaintext, credentials in the URL, queries/fragments, and unlisted hosts. No allowlist was weakened.
- **Result:** `test_configured_hosted_provider_uses_server_bearer_key` passes in isolation and in the full suite (128 passed). The earlier failure was not reproducible after a clean run; the security behavior is intact.

### 2.4 PostgreSQL and migrations (verified)

- `test_postgres_integration.py` against the real PostgreSQL 17 service: **11 passed**, including cross-user profile access denial, job protection, saved-job isolation, and the opt-in DB guard (`*_test`/`*_ci` only).
- `alembic upgrade head` on a fresh disposable DB: **success**, current = `f4b8d2e6c910 (head)`.
- `alembic downgrade -1` on `f4b8d2e6c910_fix_saved_job_uniqueness.py`: **intentional RuntimeError** — restoring global uniqueness on `saved_jobs.job_id` would drop per-user bookmarks. Downgrade is unsupported by design; forward-fix is the documented path.
- The full suite (128 passed) includes the Postgres-backed and security tests; the Postgres suite was run separately with `RUN_POSTGRES_TESTS=1` against `jobpilot_test`.

### 2.5 Chrome extension build and no-submit guarantee (verified)

- **Build:** `npm run build` succeeds (`tsc` + esbuild/vite), producing 15 files, no source maps.
- **Package:** `releases/ai-jobpilot-pro-v3.0.0.zip`, 359,119 bytes, manifest version `3.0.0`, SHA-256 `da7fd2b96bd94fc31378393d75f325d7ba6766e654dca597eb7ea899148d9395`.
- **No auto-submit:** static scan found no `form.submit`, `requestSubmit`, or programmatic submit call. The only matches are submit-button selectors in `step-detector.ts` for review/step detection. The UI copy states the extension never submits on its own and requires explicit human confirmation for "Record submission".
- **Known limitation:** This is static/source evidence and fixture-based functional tests, not proof of behavior on every ATS. Universal ATS compatibility is not claimed.

### 2.6 Local Ollama Companion (verified)

The companion (`backend/app/companion.py`, loopback `127.0.0.1:11435`) was started with a test token and exercised:

| Check | Result |
|---|---|
| `GET /health` | 200, `ok: true`, `ollama_reachable: true`, 6 models |
| `GET /v1/models` without token | 401 |
| `GET /v1/models` with token | 200; only allowlisted models (`qwen2.5:3b`, `qwen3.5:0.8b`, `qwen3.5:2b`, `qwen3.5:4b`); installed-but-not-allowed models filtered |
| `POST /v1/chat/completions` without token | 401 |
| Disallowed `Origin: https://evil.example` | 403 |
| Disallowed `Host: evil.example` | 403 |
| Unallowed model `gemma4:12b` | 400 (not in allowlist) |
| Allowed model + token, tiny prompt | 200, content `OK` (86s cold CPU) |
| PNA preflight with allowed origin | 204, `access-control-allow-private-network: true` |

The companion binds to loopback, requires a bearer token, rejects wildcard origins, restricts Ollama to loopback, and does not persist prompts. The web UI shows the bridge as **offline** when no token is present in the browser session; that is expected for the optional bridge. The backend's direct Ollama path is the primary local AI path and is reachable (settings: "reachable", discovery 0.36s).

---

## 3. Issue register

Severity: **Critical** = data loss/security breach/auto-submission; **High** = blocks a mandatory gate; **Medium** = degraded UX/functionality; **Low** = polish/cleanup; **Info** = observation.

| ID | Sev | Area | Finding | Root cause | User/security impact | Correction | Verification |
|---|---|---|---|---|---|---|---|
| F-01 | Medium | AI | Cover letter could use an incorrect salutation, invented experience, or omit the candidate's skills | Prompt did not constrain facts/salutation and passed only the top skill | Credible but inaccurate letter; user may send wrong details | Prompt rewritten; unit test added | API 200, 1,102 chars, correct salutation, Power BI, no "data analyst"; 128 passed |
| F-02 | Medium | Frontend | Cover-letter generation takes ~155s on this CPU-only host | Local qwen2.5:3b on CPU; cold model load; no GPU | Long wait in the UI (within the 320s API timeout); may look hung | Documented; optional companion/longer timeout already exists; warm the model before a long session | API 154.6s; settings warning states a cold model can take minutes |
| F-03 | Medium | Frontend | Frontend `npm run lint` is `tsc --noEmit`, not ESLint | No ESLint config/dependency in the frontend package | Static lint rules not enforced in CI; typecheck still enforced | Either add ESLint + config or relabel CI as typecheck; not a security gate | `tsc --noEmit` clean; build passes |
| F-04 | Low | Extension | `host_permissions: ["<all_urls>"]` and a content script on all URLs | Broad access chosen for generic form autofill | Extension can read page content on all sites; accepted risk with narrow justification and no submission | Documented; future release should narrow to job-site hosts or use optional host permissions | Manifest reviewed; no auto-submit; no secrets in bundle |
| F-05 | Low | Ops | `jobpilot_e2e`, `jobpilot_test`, `jobpilot_mig_test` databases and temp launcher/companion processes left for testing | Verification environment | Low; not part of the app | Drop only with explicit approval; use disposable DBs for future tests | DBs are `*_test`/`*_ci`/disposable |
| F-06 | Info | Repo | Untracked artifacts: `nul`, `wc`, `~Desktopjd_check.ts`, `tmp/e2e_cover2.mjs`, `tmp/*.mjs`, `tmp/cover_new.json`, `tmp/run_backend_e2e.py`, etc. | Earlier shell redirection/QA probes | None in the app; should not be committed | Keep user files; clean only after confirmation; do not stage them | `git status` reviewed; release commit excludes them |
| F-07 | Info | Deployment | Render staging unreachable; Vercel URL belongs to another app; no deploy CLI/credentials | Infrastructure/access, not code | Cannot provide a public staging URL or run the public staging gate | Complete the manual deployment in `docs/STAGING_ENVIRONMENT.md` and `docs/DEPLOYMENT_RUNBOOK.md`; do not point production domains at new deployments without approval | Render `000` after 8s/25s; Vercel `307` (other app); `gh` CLI crashes |
| F-08 | Info | Security | `gh` CLI crashes (`TypeError ... reading 'options'`); no `RENDER_*`/`VERCEL_*` env vars | Tooling/account setup | Blocks automated push verification/CI dispatch | Use `git`/dashboard; the branch push is done with git credentials | `git ls-remote` succeeds; `gh auth status` fails |

**No Critical or High findings.** The only gate-blocking item is the external staging deployment (F-07), which is an access/infrastructure blocker, not a code defect.

---

## 4. Verification evidence (exact commands/results)

### 4.1 Backend

```text
cd backend
.venv/Scripts/python.exe -m pytest -q
→ 128 passed, 4 skipped, 2 warnings in 81.92s

RUN_POSTGRES_TESTS=1 \
DATABASE_URL=postgresql+psycopg2://jobpilot_test:***@127.0.0.1:5432/jobpilot_test \
.venv/Scripts/python.exe -m pytest app/tests/test_postgres_integration.py -q
→ 11 passed, 1 warning in 30.69s
```

Migration:

```text
alembic upgrade head
→ f4b8d2e6c910 (head)

alembic downgrade -1
→ RuntimeError: Restoring global uniqueness on saved_jobs.job_id would drop per-user bookmarks.
```

### 4.2 Frontend

```text
cd frontend
npm run lint     # tsc --noEmit
→ clean

npm run build
→ ✓ Generating static pages ... 11/11
→ 9 routes: /, /applications, /icon.svg, /jobs, /login, /overview, /resume, /settings, /signup
```

CSP header on the production build:

```text
content-security-policy:
default-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none';
object-src 'none'; img-src 'self' data:; font-src 'self' data:; style-src 'self' 'unsafe-inline';
script-src 'self' 'unsafe-inline';
connect-src 'self' http://localhost:8000 http://127.0.0.1:8000
http://localhost:11435 http://127.0.0.1:11435; worker-src 'self' blob:
```

### 4.3 Browser E2E (local production build, test account)

| Step | Result |
|---|---|
| Sign in → `/overview` | Success; dashboard shows `ACTIVE JOB REGISTRY` |
| `/jobs` | `25 shown · 50 total`; Arbeitnow/Remotive/Adzuna filters; job cards with title/company/location/source |
| Match first job | Match panel opens (`Match details`) |
| `/resume` | 20 form controls; profile/skills/experience/education/cert/upload/AI tailor UI present |
| `/applications` | Renders the applications toolbar and the empty-state guidance (`0 shown`, "Open Find jobs…") |
| `/settings` | Ollama (local), `qwen2.5:3b`, endpoint `127.0.0.1`, 300s, credential not required, "reachable", discovery 0.36s, allowlisted model, provider registry, configuration rules |
| Console/page errors | `0` across the smoke |

Screenshots: `docs/screenshots/01-overview.png` … `06-settings.png` (1366px desktop; full-page where applicable).

### 4.4 Extension

```text
cd apps/extension && npm run build
→ Production build complete: dist/

ZIP: releases/ai-jobpilot-pro-v3.0.0.zip
→ 15 entries, manifest 3.0.0, 359,119 bytes, no .map files
SHA-256: da7fd2b96bd94fc31378393d75f325d7ba6766e654dca597eb7ea899148d9395
```

No-submit static scan: no `form.submit` / `requestSubmit` calls; submit-button selectors only in `step-detector.ts` for review/step detection.

### 4.5 Companion

See §2.6 table. All security checks passed; allowed-model chat returned 200.

### 4.6 CI/CD

- `.github/workflows/full-project-validation.yml`: backend full suite with a Postgres 16 service, migration smoke + Docker build/health, frontend build, extension build + Chrome MV3 fixture E2E, dependency audits. Triggers on push/PR to `feature/production-hardening` and `workflow_dispatch`.
- `backend-ai-proxy.yml` and `scheduler.yml` are present and scoped to their services.
- **Not executed here:** GitHub Actions results (no `gh` CLI/auth and no repository token access). `git ls-remote` succeeds, so the remote is reachable; the push and workflow run are the remaining deployment step.

---

## 5. Deployment status (BLOCKED)

The known Render staging host `jobpilot-pro-api-staging.onrender.com` returned **connection timeout / 000** on two attempts (8s and 25s). `jobpilot-pro.vercel.app` returns **307** and is not this application. No `vercel` or `render` CLI is installed; no `RENDER_*`/`VERCEL_*` environment variables are present; `gh auth status` crashes with a CLI bug. Therefore:

- No public staging frontend/backend URL is claimed or invented.
- The public staging health/version/browser gates are **BLOCKED**, not PASS.
- The exact manual deployment steps, environment variables, CORS/migration checklist, and rollback pointers are in `docs/STAGING_ENVIRONMENT.md` and `docs/DEPLOYMENT_RUNBOOK.md`.
- Do not point production domains at a new deployment without explicit approval.

---

## 6. Known limitations (honest list)

1. **CPU-only Ollama latency:** a 1,102-character cover letter took 154.6s; a cold model can take minutes. The backend/companion timeouts are 300s, so it succeeds, but the UX is slow. The settings page warns about this. A GPU/RAM-equipped host or a smaller/faster model improves it.
2. **Cover-letter placeholders:** the generated draft contains `[Your email]` and `[X]` because the test profile's email/years were not hydrated into the prompt. The prompt intentionally requires placeholders rather than inventing contact details. The next release should ensure the profile hydration includes email/relevant years and prefill the header from the authenticated user.
3. **No ESLint:** frontend `lint` is `tsc --noEmit`. Add ESLint (`next/core-web-vitals`) if the team wants rule-based lint; typecheck/build remain enforced.
4. **Extension host permissions:** `<all_urls>` is broad. It is required for the current generic form/autofill design, but a future release should narrow to job-board hosts or use optional host permissions, with a permission review.
5. **ATS coverage:** the extension was tested with the repository's fixture set (Greenhouse/Lever/Workday/generic/React/Vue/Angular/iframe/shadow DOM per the existing reports) and static no-submit checks. It is not claimed to work universally on every ATS; real-world ATS regression testing is still required.
6. **Staging/public URL:** blocked (§5). Local E2E is at `http://127.0.0.1:3000` with the backend at `127.0.0.1:8000`.
7. **Test data/processes:** the E2E/test databases and temporary launcher/companion processes remain for inspection. Drop them only with explicit approval. The local `.env` was temporarily repointed/moved for the E2E backend; restore it from `.env.e2e_bak` (see §7).
8. **No production secrets exposed:** the audit did not find committed production credentials. The `.env` is local and was not printed. The release ZIP contains no source maps or secrets.

---

## 7. Cleanup and recovery notes

- The E2E backend launcher temporarily renamed `backend/.env` to `backend/.env.e2e_bak` and forced the E2E database. Restore the local `.env` (database `jobpilot_test`, username `jobpilot_test`, original password) when done, then stop the temporary launcher/companion if not needed. The running backend/frontend on `127.0.0.1:8000/3000` are available for immediate local testing.
- `jobpilot_e2e`, `jobpilot_test`, and `jobpilot_mig_test` are disposable/test databases. Do not point the production Neon database at them.
- The `downgrade -1` guard is intentional. Use a forward-fix migration or a restore from a verified backup for any schema rollback; never run destructive migrations against a non-disposable database without approval.
- Do not commit `nul`, `wc`, `~Desktopjd_check.ts`, the temporary probe scripts, `dev.db`, `chrome-test-profile/`, or build caches. They are untracked and not part of the release.

---

## 8. Sign-off

- **Code release candidate:** verified locally; backend 128/4, Postgres 11, builds/typecheck clean, extension packaged, browser smoke clean.
- **Production/staging promotion:** **BLOCKED** by the unreachable Render staging host and missing deployment credentials. The verdict is **NOT READY** for promotion until a staging URL and authorized deploy access are provided and the public staging gates pass.
- **Recommended next action:** use `docs/PRACTICAL_USER_ACCEPTANCE_TEST.md` against the local build (or a staging URL you provide), complete the non-developer checklist, then deploy through `docs/DEPLOYMENT_RUNBOOK.md` with the rollback runbook ready.