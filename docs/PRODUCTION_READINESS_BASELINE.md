# JobPilot Pro — Production Readiness Baseline

**Audit Date:** 2026-12-07 (IST)  
**Repository:** `https://github.com/AmitKr9958/Job-auto-fill`  
**Local Path:** `C:\Users\amitk\jobpilot-pro`  
**Active Branch:** `feature/production-hardening` (`main` untouched at `7ac367e`)  
**Phase 1 Starting Checkpoint Verified:** `c10e9f4f8c223637dae148b247d85a2c852f2562` (matching `origin/feature/production-hardening`)  
**Pre-Existing Untracked Work Preserved:** `scripts/qa_*`, `scripts/route_diff.py`, `tmp/*`

---

## 1. System Architecture
- **Backend (`backend/app`):** FastAPI + SQLAlchemy + Alembic (`39` PostgreSQL tables, revision `a1b2c3d4e5f6`) + optional APScheduler + Redis-capable rate-limiter / JTI blocklist + AES-256-GCM encryption (`JPR1` resumes, `enc:v1` OAuth tokens).
- **Local AI Companion (`backend/app/companion.py`):** Loopback `127.0.0.1:11435` bridge translating OpenAI-style `/v1/chat/completions` to Ollama `/api/chat` (`think: false`), exact origin allowlist, Bearer token auth.
- **Web Frontend (`frontend/`):** Next.js `16.5.0` (App Router, Turbopack, TypeScript), React `19.3.1`, Tailwind CSS `v4`, routes `/`, `/login`, `/signup`, `/overview`, `/jobs`, `/resume`, `/applications`, `/settings`, `error.tsx`, `not-found.tsx`.
- **Chrome MV3 Extension (`apps/extension/`):** Chrome-only MV3 (`manifest_version: 3`, version `3.0.0`, release archive `releases/ai-jobpilot-pro-v3.1.0.zip`), `popup`, `side_panel`, `dashboard`, `ai-settings`, background SW, universal DOM + Shadow DOM + same-origin iframe engine.
- **Deployment Targets:** Vercel `job-auto-fill-frontend` (`prj_8yqrIgiaoXmZelayiblX5VZ0j2sH`), Render `srv-dc9ea4rm8hqs7394h6gg` (`https://jobpilot-pro-api-staging.onrender.com`), GitHub Actions (`full-project-validation.yml`, `backend-ai-proxy.yml`, `scheduler.yml`). Protected separate app `jobpilot-pro.vercel.app` is untouched.

---

## 2. Baseline Findings & Key Blockers Established Before Remediation
1. **External Staging Blocker (Critical Infrastructure):** Render staging (`srv-dc9ea4rm8hqs7394h6gg`) accepted TLS (`216.24.57.16:443` / `.18:443`) and timed out with `0` bytes returned (`curl exit 28`); no `RENDER_API_KEY`, Render CLI, or Render MCP was available locally, and `render.yaml` lacked persistent `/app/data/artifacts` disk and pointed `healthCheckPath` at liveness `/api/v1/health`.
2. **Code Defects Identified by Inspection & 6 Independent Reviews (Fixed in Subsequent Commit):**
   - `backend/app/db/session.py`: bare `postgresql://` DSNs caused `async_engine` to fail on `import psycopg` (v3).
   - `backend/app/db/migrations/env.py`: initial `connect_timeout` patch referenced `url` before `url = get_url()` (caught and fixed before finalizing).
   - `backend/app/api/application_router.py`: `POST /applications`, `PUT /applications/{id}`, and `POST /event` lacked strict parity with `/submit?confirm=true`.
   - `backend/app/core/rate_limit.py` & `auth_router.py`: 2-hit 10k bucket exhaustion could starve new victim keys; registration only throttled duplicate emails; `/verify-email/request` accepted `authorization` query param.
   - `backend/app/services/ai.py`, `ai_providers.py`, `ai_proxy_router.py`: `_template_screening_answers` contained fallback phrasing risking ungrounded years/skills; `:free` check inspected `AI_PROVIDER` rather than `openrouter.ai` host; `/api/v1/ai/test` omitted `enforce_hosted_consent`.
   - `apps/extension`: missing `"sidePanel"` permission & invalid `setPanelHeight` call; `resume-parser.ts` bundled remote `//cdnjs.cloudflare.com/.../pdf.worker.min.mjs`; privileged background handlers lacked `isExtensionUiSender`; `handleBridgeAIChat` could route off-device without consent; `custom` provider (`paid: null`) bypassed `allowPaid: false`.
   - `frontend`: `signup` signed into `/overview` with empty token under required email verification; `jobs` pagination & `Next` guard had stale state; `resume` coerced `0` years to `null`; `applications` CSV export lacked formula escaping and deferred object-URL revocation; `error.tsx`/`not-found.tsx` were absent.
