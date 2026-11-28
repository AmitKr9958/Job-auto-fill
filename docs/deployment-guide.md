# AI JobPilot Pro — Deployment Guide

**Targets:** development (local), staging, production.

---

## 1. Overview

| Layer | Dev | Staging | Production |
|---|---|---|---|
| Frontend (Web) | Next.js `dev` | Next.js in container + Vercel | Vercel (production) |
| Extension | `npm run build` → load unpacked | Same + CI sign | Chrome Web Store |
| Backend | Uvicorn (hot reload) | Gunicorn+Uvicorn workers | Managed (Render/Railway/Docker) |
| Database | SQLite (optional, via env) / Postgres in compose | Managed Postgres | Managed Postgres |
| Cache/Queue | Redis in compose | Managed Redis | Managed Redis |
| Object storage | Local `data/` dev | S3-compatible dev bucket | S3 (encrypted) |
| Monitoring | Logs console | Sentry + uptime | Sentry + Datadog/NewRelic + uptime |

---

## 2. docker-compose (local / staging)

`infra/docker-compose.yml` (reference):

```yaml
services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: jobpilot
      POSTGRES_USER: jobpilot
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    ports: ["5432:5432"]
    volumes: ["pgdata:/var/lib/postgresql/data"]

  redis:
    image: redis:7-alpine
    ports: ["6379:6379"]
    command: ["redis-server", "--appendonly", "yes"]

  backend:
    build: ../infra/docker
    env_file: .env
    ports: ["8000:8000"]
    depends_on: [postgres, redis]
    volumes: ["./app:/app:rw"]

  # Frontend is built via `npm run build` + static export or served by backend proxy

volumes:
  pgdata:
```

**Run:**  
```bash
cp infra/.env.example infra/.env   # fill DB_PASSWORD, REDIS_URL, SECRET_KEY, AI_* vars
docker compose -f infra/docker-compose.yml up -d
```

---

## 3. Production Backend (Docker)

`infra/docker/backend.Dockerfile`:

```dockerfile
FROM python:3.12-slim
WORKDIR /app
RUN pip install --no-cache-dir -r /app/requirements.txt
COPY . /app
ENV DATABASE_URL=postgresql+psycopg2://jobpilot:${DB_PASSWORD}@postgres:5432/jobpilot
ENV REDIS_URL=redis://redis:6379/0
ENV SECRET_KEY=${SECRET_KEY}
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--workers", "4"]
```

**Note:** Production runs behind a reverse proxy (nginx/Caddy) with TLS; no direct public exposure.

---

## 4. Environment Variable Template (`infra/.env.example`)

```ini
# Auth
SECRET_KEY=change-me-in-production
AUTH_TOKEN_EXPIRES_MINUTES=30
REFRESH_TOKEN_EXPIRES_DAYS=7

# Database
DATABASE_URL=postgresql+psycopg2://jobpilot:CHANGE_THIS@localhost:5432/jobpilot

# Redis
REDIS_URL=redis://localhost:6379/0

# AI provider (provider-agnostic)
AI_PROVIDER=ollama
AI_BASE_URL=http://localhost:11434/v1
AI_API_KEY=  # empty for local Ollama; set for OpenRouter/cloud
AI_MODEL=gemma4:12b
AI_TEMPERATURE=0.2
AI_TIMEOUT=120

# Storage
OBJECT_STORAGE_TYPE=local   # s3 for production
OBJECT_STORAGE_LOCAL_PATH=/app/data
OBJECT_STORAGE_S3_BUCKET=jobpilot-objects
OBJECT_STORAGE_S3_REGION=us-east-1

# Security
ENCRYPT_KEY=change-me
RATE_LIMIT_PER_MINUTE=60
CSRF_SECRET=change-me

# Notifications
TELEGRAM_BOT_TOKEN=
EMAIL_HOST=smtp.example.com
EMAIL_PORT=587
EMAIL_USER=
EMAIL_PASSWORD=

# Logging / monitoring
SENTRY_DSN=
OTEL_EXPORTER=
```

---

## 5. CI/CD

`.github/workflows/`:

| Workflow | Trigger | What it does |
|---|---|---|
| `ci.yml` | pull_request | Lint, type-check, unit tests (SQLite in-memory), build web + extension |
| `deploy-staging.yml` | push to `staging` | Builds, runs migration, deploys to staging env |
| `deploy-prod.yml` | push to `main` + manual approve | Production deploy + health check |
| `security.yml` | nightly | Dependency scan, secret scan, CSP/log review |

---

## 6. Database Migrations (Alembic)

```bash
cd apps/backend
alembic revision --autogenerate -m "describe change"
alembic upgrade head            # apply
alembic downgrade -1            # rollback
```

Production: run migrations as a separate container step before deploying app (`alembic upgrade head`).

---

## 7. Backups & Recovery

- **Postgres:** scheduled pg_dump (daily) to object storage; point-in-time recovery enabled.
- **Redis:** AOF enabled; snapshot `redis-cli BGSAVE`.
- **Object storage:** bucket versioning + lifecycle (hold docs 12mo).
- **Recovery procedure:** documented in `docs/deployment-guide.md` (restore DB + Redis + env, run migrations, verify health endpoint).

---

## 8. Observability

- Structured JSON logs (`apps/backend/core/logging.py`).
- Sentry + OpenTelemetry for traces (AI calls, jobs, applications).
- Uptime check on `/health` (backend) + `/health` (frontend).
- Background-task monitoring via queue (Celery/Dramatiq built-in + alerts on retries/failures).

---

## 9. Chrome Extension Distribution

1. `cd apps/extension && npm run build` → `dist/`
2. Load `dist` as **unpacked** in Chrome: `chrome://extensions` → Developer mode → Load unpacked.
3. For distribution: package `manifest.json` + `dist/` → zip → upload to Chrome Web Store (Auto-publish to production).
