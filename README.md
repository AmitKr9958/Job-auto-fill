# AI JobPilot Pro

A production-grade, AI-powered job search, resume‑optimization and application‑automation platform.

> **Audience / safety.** Built by and for a Power BI / BI professional. **Auto‑apply is OFF by default — the agent pauses on CAPTCHA, auth walls and “fundamentals you must confirm” and always routes submissions through human review.** Deployment is AES‑256‑encrypted at rest, role‑based access with short‑lived tokens, and an audit trail on every write.

## What it is

| Layer | Technology |
|---|---|
| Chrome Extension | Manifest V3 · React · TypeScript · Vite · Tailwind CSS |
| Web Dashboard | Next.js · React · TypeScript · Tailwind · shadcn/ui · Recharts |
| Backend API | Python · FastAPI · Pydantic · SQLAlchemy · PostgreSQL · Redis + a job queue |
| Database | PostgreSQL — 33 tables, migrations, row‑level access, soft delete |
| AI | Ollama (OpenAI‑compatible) for match scoring, resume rewrite, cover letters |
| Infra | docker‑compose (Postgres + Redis + backend), GitHub Actions CI, Alembic migrations |

## Core workflow

1. **Onboard** — upload/profile a master resume (PDF · DOCX · TXT) and job preferences.
2. **Discover** — multi‑source job search (Naukri, LinkedIn, Indeed, Foundit, Glassdoor, Wellfound, Instahyre, Cutshort, company career portals, Greenhouse / Lever / Workday / SmartRecruiters / Ashby).
3. **Score** — explainable 0–100 match (skills 25%, experience 20%, responsibilities 15%, designation 10%, industry 10%, location 5%, compensation 10%, growth 5%), user‑customisable.
4. **Shortlist** — score ≥ 0.40, age < configured days.
5. **Tailor** — generate job‑specific, ATS‑optimised resumes + cover letters (original vs. revised side‑by‑side, keyword coverage, edit/approve).
6. **Track & apply** — browser automation fills forms; pauses on CAPTCHA/auth/fundamentals; human reviews; submission saved to the central DB; history tracked.

## Repository layout

```bash
jobpilot-pro/
├── backend/          FastAPI app (config, db, models, schemas, api, services, alembic, tests)
├── frontend/         Next.js dashboard (src/app, components, lib, hooks, styles)
├── extension/        Chrome MV3 extension (background, content, popup, side_panel)
├── infra/            docker-compose.yml, CI workflows
└── docs/             architecture, API contract, DPIA, deployment guide
```

## Deployment Documentation

> **New free-tier deployment documentation (2026-12-01):**

```bash
jobpilot-pro/
├── docs/             architecture, API contract, DPIA, deployment guide
├── FREE_TIER_PROVIDER_COMPARISON.md  # provider comparison (Vercel/Render/Neon/cloudflare)
├── DEPLOYMENT_ARCHITECTURE.md        # free-tier architecture & data flow
├── FREE_DEPLOYMENT_GUIDE.md          # step-by-step deployment guide
├── PRODUCTION_ENVIRONMENT_VARIABLES.md  # complete env var reference
├── DATABASE_MIGRATION_AND_RECOVERY.md  # migration & recovery procedures
├── SCHEDULER_DEPLOYMENT_GUIDE.md     # GitHub Actions scheduler configuration
├── AI_AND_OLLAMA_DEPLOYMENT_GUIDE.md     # AI deployment models (local vs cloud)
├── DEPLOYED_E2E_TEST_REPORT.md       # end-to-end test results
├── PRODUCTION_SECURITY_REPORT.md     # security audit results
├── FREE_TIER_COST_AND_LIMITS.md      # cost & limits
├── ROLLBACK_AND_RECOVERY_GUIDE.md    # rollback & recovery
└── FINAL_DEPLOYMENT_STATUS.md        # final acceptance report
```

## Quick start (local)

```bash
# 1. Backend
cd backend
python -m venv .venv && source .venv/bin/activate   # or .venv\Scripts\activate on Windows
pip install -r requirements.txt
cp .env.example .env   # fill DATABASE_URL / REDIS_URL / SECRET_KEY

# 2. Databases
# - PostgreSQL (see infra/docker-compose.yml for a ready cluster) OR run local sqlite:
#   settings.DATABASE_URL=sqlite+aiosqlite:///./dev.db
# - Redis (for the job queue / cache)

# 3. Run
uvicorn app.main:app --reload --port 8000

# 4. Frontend (separate terminal)
cd ../frontend
npm install && npm run dev

# 5. Extension (separate terminal)
cd ../extension
npm install && npm run build
# Load `extension/dist` as an unpacked extension in Chrome.
```

## Security & compliance

- Passwords: **bcrypt** (cost 12). Auth: **JWT (HS256)**, short‑lived access + rotating refresh.
- AES‑256‑GCM encryption at rest for PII / resume artefacts + DB-level row‑level access.
- **DPIA** and **ISO 27001** mappings documented in `docs/`. Builds are auditable via `audit_logs` (every create/update/delete is logged).
- No PII is ever “invented” — the AI only re‑wording and keyword injection; it is instructed never to fabricate experience, qualifications, salary history, or dates.

## Billing model

SaaS‑style usage: subscribe to tiers (Freelance / Professional / Enterprise), track AI tokens + applications in `subscriptions`, `ai_usage_logs` and `notifications`. No hard limit on locally‑run Ollama; cloud provider tokens are metered.

## Tests

```bash
cd backend
pytest -q          # unit + integration (sqlite in‑memory for isolation; Postgres via env var)
```
