# Installation

## Prerequisites

- Windows 10/11 (audited host), macOS or Linux.
- Python 3.11+ (3.12 recommended; production image uses 3.12).
- Node.js 22+ (CI uses Node 22; local audit used Node 26).
- PostgreSQL 14+ for a local database, or a Neon connection string.
- Google Chrome (the extension is Chrome-only).
- Ollama for local AI (optional for the app to start, required for generation).

## Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
copy .env.example .env
```

Edit `backend/.env`:

```dotenv
DATABASE_URL=postgresql+psycopg2://USER:PASSWORD@127.0.0.1:5432/jobpilot
ENVIRONMENT=development
SECRET_KEY=<at least 32 random characters>
CREATE_ALL_ON_START=false
```

Generate a secret without printing it:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Apply migrations:

```powershell
.\.venv\Scripts\python.exe -m alembic -c alembic.ini upgrade head
```

Run:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Verify:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/api/v1/health
```

## Frontend

```powershell
cd frontend
npm ci
$env:NEXT_PUBLIC_API_URL="http://127.0.0.1:8000"
npm run dev
```

The fallback for local development is `http://127.0.0.1:8000` when the page is
served from `localhost` or `127.0.0.1`. Production builds must set
`NEXT_PUBLIC_API_URL` explicitly.

## Chrome extension

```powershell
cd apps/extension
npm ci
npm run build
```

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Choose **Load unpacked**.
4. Select `apps/extension/dist`.
5. Open the extension options and set the backend URL.
6. Confirm the popup opens and the service worker is active.

## Database notes

- A fresh database must be created empty; migrations own all DDL.
- `CREATE_ALL_ON_START=true` is a development convenience only. It must be
  false in deployed environments.
- PostgreSQL integration tests are opt-in because they drop tables in a
  disposable database:

```powershell
$env:DATABASE_URL="postgresql+psycopg2://USER:PASSWORD@127.0.0.1:5432/jobpilot_test"
$env:RUN_POSTGRES_TESTS="1"
.\.venv\Scripts\python.exe -m pytest app/tests/test_postgres_integration.py -q
```

## Ollama

See [LOCAL_OLLAMA_SETUP.md](LOCAL_OLLAMA_SETUP.md).

## Common install failures

| Symptom | Cause | Fix |
|---|---|---|
| `SECRET_KEY ... at least 32 characters` | local `.env` has a short key | rotate to a 32+ character random secret |
| `ModuleNotFoundError: jwt` | stale virtualenv | `pip install -r requirements.txt` |
| `column ... does not exist` | migrations not applied | `alembic upgrade head` |
| Frontend calls `localhost:8000` from a hosted page | missing `NEXT_PUBLIC_API_URL` | set it in the frontend host and rebuild |
| CORS error | frontend origin not in `BACKEND_CORS_ORIGINS` | add the exact HTTPS origin; never use `*` in production |
