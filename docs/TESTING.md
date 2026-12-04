# Testing and acceptance evidence

Date: 2026-12-05 (Asia/Calcutta). Real Chrome, real PostgreSQL migration,
real local Ollama.

## Backend

Command:

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest app/tests -q
```

Result: **107 passed, 4 skipped, 0 failed** in 70s.

CI-equivalent run (Python 3.12 + PostgreSQL 16 + opt-in Postgres tests):
**118 passed, 3 skipped, 0 failed**. GitHub Actions run
`47428424220` on commit `fdfc3b3` is green for backend, frontend, extension,
migration smoke and the blocking dependency audit.

Skips are explicit:

- `test_postgres_integration.py` — requires `RUN_POSTGRES_TESTS=1` and a
  disposable `*_test`/`*_ci` database. It drops tables by design.
- `test_ai_live.py` — three tests require `RUN_AI_LIVE=1` and a running Ollama.

The suite includes:

- auth, registration, login, JWT validation and cross-account isolation;
- the full profile → skill → resume upload/download → job → match →
  application → submit-confirmation → analytics workflow;
- mocked live-source import, restart-safe migrations, AI contract and fallback
  tests, analytics isolation and scheduler contracts.

## Real AI

Command:

```powershell
$env:RUN_AI_LIVE="1"
.\.venv\Scripts\python.exe -m pytest app/tests/test_ai_live.py -q -s
```

Result: **3 passed**, 0 failed.

- Provider: Ollama, model `qwen2.5:3b`, model available = true.
- Chat returned `PONG` in 77.5s (cold-ish load).
- Cover letter: 1,536 characters in 88.7s.
- The browser E2E clicked the UI's “Test real connection” and received a real
  completion from Ollama. Cover-letter generation was validated through the
  real service test above, not by clicking the cover-letter button in that E2E.
- The resume-tailoring endpoint has contract/fallback tests; a full real-model
  tailoring call was not part of this acceptance run.

A warm short prompt measured ~2.9s. A 300s timeout is therefore used locally.

## Frontend

Command:

```powershell
cd frontend
$env:NEXT_PUBLIC_API_URL="https://jobpilot-pro-api-staging.onrender.com"
npm run build
```

Result: **exit 0**, TypeScript clean, routes `/`, `/login`, `/signup`,
`/overview`, `/jobs`, `/resume`, `/applications`, `/settings`, `/icon.svg`.

## Browser end-to-end (Chrome)

Runner: `node .tmp/e2e_full.cjs` (local Playwright, installed Chrome), against a
fresh migrated PostgreSQL database and local Ollama.

Result: **PASS**, 14 steps, 0 page errors, 0 failed requests.

1. Open signup.
2. Register a synthetic account.
3. Save a synthetic profile.
4. Add a skill.
5. Upload/parse a synthetic TXT resume and verify stored data.
6. Discover 50 real jobs from Arbeitnow/Remotive.
7. Compute an explainable match (e.g. 63%).
8. Create an application record (nothing submitted).
9. Update status to “Interested” and mark reviewed.
10. View AI settings: provider reachable, model listed.
11. Run a real AI connection test.
12. View analytics derived from the test account only.
13. Sign out.
14. Sign in again and verify session persistence.

The only console error was a missing favicon before the icon was added; an
`icon.svg` was added afterwards.

Screenshots (local evidence, not committed):
`.tmp/e2e_overview.png`, `.tmp/e2e_resume.png`, `.tmp/e2e_applications.png`,
`.tmp/e2e_settings.png`.

## Chrome extension

Build:

```powershell
cd apps/extension
npm ci
npm run build
```

Result: exit 0; all MV3 bundles emitted.

Functional suite: Chrome for Testing 158.0.8127.107, CDP-attached Playwright,
synthetic fixture pages, no mocked browser APIs.

Result: **14 PASS, 0 FAIL, 1 BLOCKED, 2 SKIPPED (17 total)**.

Passed: MV3/service worker, content-script execution, DOM field detection,
candidate mapping, real input autofill, dynamic fields, submission
authorization gate, tracker persistence, AI settings persistence/model switch,
invalid API key handling, backend-unavailable behavior, safe cancellation,
multi-step navigation.

Blocked: screening-answer generation path (requires
`JOBPILOT_AI_TEST_ENABLED=true` and a configured test AI endpoint).

Skipped: Shadow DOM traversal and iframe traversal are fixture capabilities that
the extension suite does not assert. Not claimed as working.

## Dependency audits

```text
pip-audit -r backend/requirements.txt   → No known vulnerabilities
npm audit (frontend)                   → 0 vulnerabilities
npm audit --audit-level=high (extension) → 0 vulnerabilities
```

See [SECURITY.md](SECURITY.md).

## PostgreSQL migration

A disposable database was created, `alembic upgrade head` was run, and the
schema was inspected:

- 35 objects including `alembic_version`
- `scheduled_jobs` present
- `education_match` present
- revision `d9a3c4e5f601`
- all `created_at`/`updated_at` gaps reconciled (30 tables in the original
  migration were missing them)

A full registration and booking workflow passed against that migrated database.

## Staging verification (real Render + Neon)

- `GET /api/v1/health` → 200, `database=ok`.
- `GET /api/v1/version` → deployed commit matches the pushed commit.
- Synthetic registration and profile update succeeded.
- Live job discovery imported 10 records (Arbeitnow).
- Match returned 63%.
- Two separate synthetic users matched and tracked the **same** job:
  - application create: 201 and 201
  - each user's application list: 1
- `PUT/GET /api/v1/integrations/linkedin` with synthetic OAuth values returned
  200 and **did not** contain the access or refresh token values.
- `GET /api/v1/ai/status` → 200 with `configured=false` and an explicit reason.

## Frontend security headers

Built frontend served with CSP, HSTS, `nosniff`, `DENY`, Referrer-Policy and
Permissions-Policy. A Chrome smoke test opened `/login`, navigated to `/signup`,
and reported **zero console/page errors**.

## Not tested / blocked

- Vercel deployment of this repository: no project/token verified.
- Render staging revision: pending push/auto-deploy verification.
- Hosted free AI provider: no key configured; only local Ollama was exercised.
- Shadow DOM/iframe extension traversal.
- Live ATS vendor forms beyond fixtures.
- Production promotion: requires owner approval.
