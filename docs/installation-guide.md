# AI JobPilot Pro — Installation & Local Development Guide

## Prerequisites

- **OS:** Windows 10/11 (primary), macOS, or Linux
- **Node.js** 20+ (LTS) — for web + extension
- **Python** 3.12+ — for backend
- **Git**
- **Docker + Docker Compose** (optional, for Postgres/Redis)
- **Ollama** (for local AI) — `winget install Ollama.Ollama`
- **Chrome** (or Chromium/Edge) for extension dev

---

## 1. Clone & Setup

```bash
git clone https://github.com/your-org/ai-jobpilot-pro.git
cd ai-jobpilot-pro

# Root: install shared tooling
npm install --ignore-scripts
```

---

## 2. Backend

```bash
cd apps/backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt

cp .env.example .env
# Edit .env: DATABASE_URL, REDIS_URL, SECRET_KEY, AI_* (use Ollama for local)
```

**Run the backend:**
```bash
uvicorn app.main:app --reload --port 8000
```
Open `http://localhost:8000/docs` to see the OpenAPI docs.

---

## 3. Frontend (Web Dashboard)

```bash
cd ../web
npm install
cp .env.example .env.local
# VITE_API_URL=http://localhost:8000/v1

npm run dev
```
Open `http://localhost:3000`.

---

## 4. Chrome Extension

```bash
cd ../extension
npm install
npm run dev        # builds to dist/
# Load dist/ as unpacked in Chrome (chrome://extensions → Load unpacked)
```

**Tip:** Use the side panel + popup during development; the extension works standalone (profile autofill) even without a cloud backend.

---

## 5. Databases

**Option A — SQLite (fastest local dev, no Docker):**
```ini
DATABASE_URL=sqlite+aiosqlite:///./dev.db
```
**Option B — PostgreSQL via docker-compose:**
```bash
cd infra
docker compose up -d postgres redis
# then set DATABASE_URL=postgresql+psycopg2://jobpilot:CHANGE_THIS@localhost:5432/jobpilot
```
Run migrations:
```bash
alembic upgrade head
```

---

## 6. AI (local Ollama)

```bash
ollama pull gemma4:12b   # or any OpenAI-compatible model
# (any model with OpenAI-compat endpoint will work)
```

Backend picks it up from `AI_PROVIDER`, `AI_BASE_URL`, `AI_MODEL`.

---

## 7. Verify the installation

1. Backend: `GET /health` → `{"status":"ok"}`
2. Register: `POST /auth/register` → `{access_token, refresh_token}`
3. Web dashboard: login → dashboard shell renders
4. Extension: sign in → sync status shows "connected"

---

## 8. Development workflow

- **Backend:** run `uvicorn --reload` for hot-reload; run `pytest -q` for tests.
- **Web:** `npm run dev` (Fast Refresh); `npm run build` + `npm run start` for prod build.
- **Extension:** `npm run dev` → rebuild → refresh extension page.
- **DB migrations:** `alembic revision --autogenerate` before starting new work.
- **Logs:** tail `apps/backend/logs/`; structured JSON for prod.

---

## 9. Troubleshooting

| Symptom | Fix |
|---|---|
| `DATABASE_URL` mismatch | Ensure DB container up OR sqlite file present; run `alembic upgrade head` |
| `o11y: AI provider unreachable` | `ollama pull` the model; set `AI_BASE_URL` correctly |
| Extension won't load | `chrome://extensions` → check for errors; confirm `manifest.json` is valid |
| Redis connection refused | Start Redis (`docker compose up -d redis` or run Redis locally) |
| 401 on API calls | Refresh token; backend JWT exp in `.env` (`AUTH_TOKEN_EXPIRES_MINUTES`) |

---

## 10. Cleaning up / reset

```bash
# Reset local DB (dev only)
cd apps/backend
alembic downgrade -1  # or recreate DB + upgrade head
# Or: rm dev.db (sqlite)
```
