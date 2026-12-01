# JOBPILOT INSTALLATION GUIDE

**Date:** 2026-12-01
**Repo:** https://github.com/AmitKr9958/Job-auto-fill
**Branch:** feature/production-hardening

---

## Prerequisites

| Tool | Version | Purpose |
|------|---------|---------|
| Python | 3.10+ | Backend runtime |
| Node.js | 18+ | Frontend & extension |
| PostgreSQL | 14+ | Database |
| Redis | 7+ | Cache & queue |
| Docker (optional) | 24+ | Container deployment |

---

## Quick Start (Local Development)

```bash
# 1. Clone the repository
git clone https://github.com/AmitKr9958/Job-auto-fill.git
cd Job-auto-fill

# 2. Set up the backend
cd backend
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -r requirements.txt

# 3. Configure environment
cp .env.example .env
# Edit .env: set DATABASE_URL, REDIS_URL, SECRET_KEY

# 4. Start PostgreSQL and Redis
# (Use docker-compose or your local database)

# 5. Run migrations
alembic upgrade head

# 6. Start the backend
uvicorn backend.app.main:app --reload

# 7. Set up the frontend
cd ../frontend
npm install
npm run dev

# 8. Set up the extension
cd ../extension
npm install
npm run build
```

---

## Environment Variables

| Variable | Required | Default | Purpose |
|----------|----------|---------|---------|
| `DATABASE_URL` | Yes | — | PostgreSQL connection string |
| `REDIS_URL` | No | `redis://localhost:6379/0` | Redis connection |
| `SECRET_KEY` | Yes | — | JWT signing key |
| `AI_PROVIDER` | No | `ollama` | AI provider |
| `AI_BASE_URL` | No | `http://127.0.0.1:11434/v1` | Ollama base URL |
| `AI_MODEL` | No | `gemma4:12b` | AI model |
| `AI_API_KEY` | No | — | API key for remote providers |
| `AI_TIMEOUT_SECONDS` | No | `90` | AI request timeout |
| `AI_FALLBACK_MODE` | No | `template` | Fallback text mode |
| `BACKEND_CORS_ORIGINS` | No | `["http://localhost:3000", "http://localhost:5173"]` | Allowed origins |

---

## Chrome Extension Configuration

### Loading the Extension

1. Open Chrome and navigate to `chrome://extensions/`
2. Enable **Developer mode**
3. Click **Load unpacked**
4. Select `extension/dist/` (production build) or `extension/` (source)

### Extension Permissions

| Permission | Purpose |
|------------|---------|
| `storage` | Save user preferences and settings |
| `tabs` | Access job pages for autofill |
| `activeTab` | Access current tab content |
| Native messaging | Communications with backend (if used) |

---

## Production Deployment

### Option 1: Docker Compose

```bash
# 1. Clone the repository
git clone https://github.com/AmitKr9958/Job-auto-fill.git
cd Job-auto-fill

# 2. Configure environment
cp infra/docker-compose.yml .env
# Edit .env: set DATABASE_URL, SECRET_KEY

# 3. Start services
docker-compose up -d

# 4. Run migrations
docker-compose exec backend alembic upgrade head

# 5. Access the application
# Frontend: http://localhost:3000
# Backend API: http://localhost:8000
```

### Option 2: Standalone (No Docker)

```bash
# 1. Set up the backend (see Quick Start)
# 2. Set up the frontend (see Quick Start)
# 3. Set up the extension (see Quick Start)
# 4. Configure firewall to allow ports 3000, 8000, 5432
```

---

## Release Installation

### Download Release ZIP

1. Go to the releases page: https://github.com/AmitKr9958/Job-auto-fill/releases
2. Download the latest release ZIP
3. Extract to a directory
4. Follow the Docker Compose steps above for deployment

### Verify SHA-256

```bash
sha256sum ai-jobpilot-pro-v1.0.0.zip
# Compare with: SHA-256 in release notes
```

---

## CI/CD Pipeline (GitHub Actions)

The repository includes GitHub Actions workflows:

1. **Backend tests** — pytest on PostgreSQL
2. **Extension tests** — CDP, Playwright, unit
3. **Build validation** — TypeScript, Vite, extension build
4. **Security scan** — static analysis, dependency check

**Trigger:** Push/PR to `feature/production-hardening`

---

## Troubleshooting

| Issue | Solution |
|-------|----------|
| Backend won't start | Check `DATABASE_URL` and `SECRET_KEY` in `.env` |
| Chrome extension won't load | Enable Developer mode, load `extension/dist/` |
| Ollama 403 | Set `OLLAMA_ORIGINS` to allow extension origin |
| PostgreSQL connection failed | Check `DATABASE_URL` and PostgreSQL is running |
| Migration errors | Run `alembic upgrade head` again |
| Extension crashes | Check `chrome://extensions/` for errors |

---

## Support

- **GitHub Issues:** https://github.com/AmitKr9958/Job-auto-fill/issues
- **Security Issues:** Email security contact (do not use public issues)
- **Documentation:** See `docs/` folder
