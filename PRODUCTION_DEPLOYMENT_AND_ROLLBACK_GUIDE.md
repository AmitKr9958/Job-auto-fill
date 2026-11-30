# PRODUCTION DEPLOYMENT & ROLLBACK GUIDE — AI JobPilot Pro v3.0

**Repository:** `C:\Users\amitk\jobpilot-pro`
**Protected working branch:** `feature/production-readiness`
**Baseline commit:** `a9c9522`
**Milestone version:** `3.0.0`
**Audience:** operators deploying to a local/test environment, and release engineers performing rollback.

> **Safety.** Never deploy, publish, or expose a production build without explicit approval. Never commit secrets, local databases, browser profiles, or test artifacts. This guide covers local/test deployment and rollback; production deployment requires explicit user approval.

---

## 1. Scope and environment overview

| Concern | Dev / test | Production (planned) |
|---|---|---|
| Application database | `dev.db` (SQLite, repo root) | PostgreSQL, dedicated production DB |
| Test database | `jobpilot_test` (disposable, PostgreSQL) | `jobpilot` (dedicated production DB) |
| Backend | `uvicorn app.main:app --port 8000` (FastAPI) | WSGI/ASGI behind a reverse proxy + process manager |
| Frontend | `next dev --port 3000` | `next start` behind a reverse proxy (HTTPS) |
| Chrome extension | Load `extension/dist` unpacked | Load `extension/dist` unpacked |
| AI provider | Ollama (`127.0.0.1:11434/v1`, `gemma4:12b`) | User-deployed/licensed provider or gateway |
| Storage | `data/artifacts` (encrypted) | Managed secret store + encrypted artifact store |

**Protection rules (hard):** no secrets in source, Git, logs, ZIPs, or reports. No production DB for destructive tests. PostgreSQL integration tests only against `jobpilot_test`.

---

## 2. Repository layout and entry points

```
jobpilot-pro/
├── backend/               # FastAPI app (backend/app/)
│   ├── app/main.py        # app factory + lifespan (dev bootstrap)
│   ├── app/config.py      # pydantic-settings (VERSION, DATABASE_URL, etc.)
│   ├── app/db/            # SQLAlchemy Base, sessions, Alembic migrations
│   ├── app/api/           # 18 routers
│   └── app/services/      # ai, job, match, resume, user, work_experience
├── frontend/              # Next.js 15 (React 19)
├── extension/             # MV3 React 18 + TS + Vite
├── releases/              # protected release ZIPs (do not modify)
└── releases/              # backup copies only
```

---

## 3. Prerequisites

- Node.js >= 18.0.0 (root and `extension/` have local `node_modules`).
- Python 3.10+ (backend venv at `backend/.venv`).
- PostgreSQL client tooling (`psql`/`pg_isready`) for DB tasks. (Not yet installed on this host; planned for local test env.)
- Google Chrome for any browser tests (never Edge).

---

## 4. Build commands

### Backend
```cmd
cd backend
# dependencies
backend\.venv\Scripts\pip install -r requirements.txt   # or equivalent
# migrations (offline to inspect SQL, online to apply)
alembic upgrade head
```

### Frontend
```cmd
cd frontend
npm install
npm run build          # -> .next/
npm start              # -> next start, port 3000
```

### Chrome extension
```cmd
cd extension
npm install
cp .env.example .env   # VITE_API_URL=http://localhost:8000/v1
npm run build          # -> dist/ (6 bundles)
```

### Root orchestration (broken at baseline)
The root `package.json` lists workspaces `packages/*` and `apps/*`, but the real directories are `frontend/` and `extension/`. `npm install:all` and the root `build:*` scripts fail as written. Reconcile before packaging (see `PRODUCTION_IMPLEMENTATION_ROADMAP.md` §6 for version drift; §5 for the blocked phases).

---

## 5. Startup sequence (local / test)

1. **Start PostgreSQL** (test env only) and set `DATABASE_URL` to the disposable test DB. Do not set it to the production/development DB.
2. **Start backend:**
   ```cmd
   cd backend
   backend\.venv\Scripts\uvicorn app.main:app --port 8000 --host 127.0.0.1
   ```
3. **Start frontend:**
   ```cmd
   cd frontend
   npm run dev          # port 3000
   ```
4. **Start AI provider** (Ollama or a configured gateway) with `OLLAMA_ORIGINS` allow-listed for the extension origin.
5. **Load the extension** in Chrome: `chrome://extensions` → Developer mode → **Load unpacked** → `extension/dist`.

Verify: browser reaches `http://localhost:3000`, backend `/docs` returns, extension sends no unregistered requests.

---

## 6. Configuration

### Environment variables (dev/test)
Create an untracked `.env` in `backend/` (never commit):
```
SECRET_KEY=change-me-in-production
DATABASE_URL=postgresql+psycopg2://jobpilot_test:***@localhost:5432/jobpilot_test
AI_PROVIDER=ollama
AI_BASE_URL=http://127.0.0.1:11434/v1
AI_MODEL=gemma4:12b
AI_TIMEOUT_SECONDS=90
CREATE_ALL_ON_START=false          # production: Alembic owns DDL
BACKEND_CORS_ORIGINS=http://localhost:3000,http://localhost:5173
```

### Extension `.env`
```
VITE_API_URL=http://localhost:8000/v1
```

**Never commit `.env` or any credential. `.gitignore` already covers `.env`, `*.db`, `node_modules/`, etc.**

---

## 7. Database migration procedure

### Development (SQLite)
The app's `lifespan` auto-creates tables when `CREATE_ALL_ON_START=True`. Do not rely on this in production.

### Production (PostgreSQL)
1. Provision a dedicated production database and a dedicated role (least privilege).
2. Confirm `alembic.ini` targets the production database.
3. From the backend directory:
   ```cmd
   cd backend
   alembic upgrade head
   ```
4. Confirm the migration applied in order: `alembic history` → `alembic current`.
5. Do not run migrations against the persistent development database.

**Versioning:** `backend/app/config.py` `VERSION` is currently `1.0.0`; reconcile to `3.0.0` before any release build (see roadmap §6).

---

## 8. Release packaging

```cmd
# 1. Build each component
cd extension && npm run build
cd frontend && npm run build
# 2. Assemble the ZIP (exclude secrets, node_modules, .db, dist intermediates)
# 3. Verify
certutil -hashfile ai-jobpilot-pro-vX.X.X.zip SHA256
unzip -t ai-jobpilot-pro-vX.X.X.zip   # or 7z t
# 4. Record SHA-256 in RELEASE_NOTES.md/COMPLETE_BASELINE_ARCHITECTURE_AUDIT.md
```

**Protected baseline artifacts (do not modify):**
| Artifact | SHA-256 |
|---|---|
| `releases/ai-jobpilot-pro-v1.0.0.zip` | `9a4d04503018f1eb4ad33ba7263c36b5dbb3adefe0b48cf57f3fb927b5b775df` |
| `releases/ai-jobpilot-pro-v2.0.0.zip` | `ecceabd532755e27c682959ebc0f89b504a5e81c4f01006f92eae85129e72e87` |
| `releases/ai-jobpilot-pro-v3.0.0-rc1.zip` | `f9d00e0bc9320292d3e4938597d82d3fb8725bfcf61c5ace52830685431b9012` |
| `releases/ai-jobpilot-pro-v3.0.0-rc1-rollback.zip` | `704ecbdae13eb351c04d68f265d88d3f60cd91bc621161260b4dd408f8f31007` |

---

## 9. Rollback procedure

Rollback is supported **only through the protected release-ZIP chain** (v1.0.0 / v2.0.0 / v3.0.0-rc1-rollback). No rollback logic is embedded in the binaries.

1. **Stop** the backend and frontend processes.
2. **Back up** the current `dev.db` and `data/artifacts` (destructive changes during rollback are forbidden; prefer export).
3. **Extract** the rollback ZIP into a clean directory (verify `testzip = OK` first) to a location outside the repo.
4. **Restore version/ports/config:** ensure the extracted copy uses the same ports (backend `8000`, frontend `3000`) and is loaded as the unpacked extension.
5. **Restore the database:** reattach the backup of `dev.db` (or recreate from a known-good snapshot). Do not overwrite a database that contains user data unless you have exported it first.
6. **Verify:**
   - Backend `/health` responds.
   - Frontend loads; no page errors.
   - Extension loads and no registered-requests spikes occur.
   - Migration state `alembic current` matches the target (do not downgrade unless restoring a prior DB snapshot).
7. **Log** the rollback: date, ZIP SHA-256, which service was restored, who approved.

**Rollback order.** If a later version is more stable, upgrade via a fresh release build (never by editing a running build). If a release is broken, restore from `v3.0.0-rc1-rollback.zip` (the only rollback ZIP present).

---

## 10. Secret management

| Rule | Enforcement |
|---|---|
| No credentials in source, Git, logs, ZIPs, reports | `.gitignore` (incl. `*.env`, `*.db`, `node_modules`) |
| No hardcoded secrets | `backend/app/config.py` uses `SECRET_KEY` field default `change-me-in-production`; override via `.env` or environment |
| Encryption | Use a managed secret store for `SECRET_KEY` and provider credentials in deployment |
| Scanning | `npm audit --omit=dev` (0 prod vulns); no `eval`/`new Function` in 6 dist bundles |

**This host:** `backend/.env` was never confirmed present and contains no secrets. If one exists, delete any live credential values immediately.

---

## 11. Health checks

| Endpoint / command | Expected | Notes |
|---|---|---|
| `GET /health` (backend) | 200 | Confirms app start |
| `GET /docs` (backend) | 200 | OpenAPI |
| `GET /` (frontend) | 200 | Dashboard |
| `GET /api/v1/health` | 200 | Router health (if present) |
| Extension `chrome://extensions` | no unregistered requests | message-routing check |
| DB | connection OK | `pg_isready` (test env) |

Frontend can inject `_next/server/error-page.js` — the page-level component asserts `error.name === 'RouteError' && error.status === 404`; verify 404 handling in browser.

---

## 12. Monitoring and observability (planned)

- Backend logs at `INFO` in development, `WARNING` in production.
- No structured metrics are wired at baseline. Add `+stdout` logging and uptime/version metrics before production.
- Rate limiting is configured as a placeholder; prove it end-to-end before relying on it in production.

---

## 13. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Backend fails to start | `DATABASE_URL` unreachable / default PG creds | Set `DATABASE_URL` to a reachable test DB |
| `Table 'audit_logs' already defined` | pytest import-chain (dev) | Do not run the suite against a random CWD; use `backend/.venv/Scripts/python.exe`; regressions already mitigated in `conftest.py` |
| Ollama `chat/completions` stalls | cold-start inference; `OLLAMA_ORIGINS` | Allow extension origin; increase `AI_TIMEOUT_SECONDS`; verify with longer budget |
| Extension 403 on AI | `OLLAMA_ORIGINS` mismatch | Allow the extension origin in Ollama config |
| Extension `dist` missing | build not run | `cd extension && npm run build` |
| Frontend route 404 | Next.js build cache stale | `rm -rf frontend/.next && npm run build` |
| DB migration out of order | Alembic revision drift | `alembic heads` to inspect; never `downgrade` on a live DB without a backup |
| `npm install:all` fails | root workspaces stale (`apps/*`/`packages/*`) | Reconcile `package.json` workspaces to `frontend/`/`extension/` |

---

## 14. Deployment approval gates

Explicit approval is required before:
- Publishing an extension to the Chrome Web Store.
- Sending real applications or messages.
- Using real user credentials / personal information in external services.
- Production deployment.
- Spending money on paid services.
- Destructive database operations outside the disposable `jobpilot_test` DB.

---

## 15. Current deployment status

| Component | Build | Start | Health | Notes |
|---|---|---|---|---|
| Backend (FastAPI) | source | `uvicorn app.main:app` | `/health` OK | PostgreSQL blocked (B1) |
| Frontend (Next.js) | buildable | `next dev` | `/` OK | Dashboard not browser-launched this session |
| Extension (MV3) | `dist/` built | loaded unpacked | no unregistered requests | CDP 9224 not running (B5) |
| Database | SQLite `dev.db` | dev bootstrap | in-memory queries | Postgres test env not provisioned (B1) |
| AI provider | Ollama only | running | `/api/tags` 200 | `chat/completions` not completing (B3) |
| Tests | SQLite 23/23; extension 110/110; backend 11 BLOCKED | — | — | backend harness on B2 |

**Deployment summary:** Build and start paths are documented and largely interoperable. The blocker chain is: no PostgreSQL (B1) → backend suite cannot collect (B2) → no live AI/ATS verification (B3/B5). None of these block the build/start path itself.
