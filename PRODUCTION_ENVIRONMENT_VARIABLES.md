# PRODUCTION_ENVIRONMENT_VARIABLES.md

## JobPilot Pro — Production Environment Variables Reference

> Complete reference for all environment variables required in production.
> **No secrets are stored in this document.**

---

## 1. Mandatory Variables

| Variable | Required | Description | Example |
|----------|----------|-------------|---------|
| `DATABASE_URL` | **Yes** | PostgreSQL connection string (Neon) | `postgresql+psycopg2://user:pass@ep-xxx.us-east-1.aws.neon.tech/jobpilot?sslmode=require` |
| `SECRET_KEY` | **Yes** | Secret for JWT signing (min 32 chars) | `<random string from secrets.token_urlsafe(32)>` |
| `ENVIRONMENT` | No | Environment identifier | `production` |
| `CREATE_ALL_ON_START` | No | Auto-create all tables on startup | `false` |
| `AI_PROVIDER` | No | AI provider type | `ollama` |
| `AI_BASE_URL` | No | AI API base URL | `http://127.0.0.1:11434/v1` |
| `AI_MODEL` | No | AI model name | `gemma4:12b` |
| `AI_FALLBACK_MODE` | No | Fallback mode when AI unavailable | `template` |
| `AI_PROXY_ALLOWED_HOSTS` | No | Allowed hostnames for AI proxy | `127.0.0.1,localhost,::1` |
| `AI_ALLOWED_MODELS` | No | Comma-separated list of allowed models | (empty = all) |
| `BACKEND_CORS_ORIGINS` | No | Comma-separated CORS origins | `http://localhost:3000,https://jobpilot.vercel.app` |
| `MAX_JOB_AGE_DAYS` | No | Max age of jobs to consider | `7` |
| `HIGH_RELEVANCE_THRESHOLD` | No | Score threshold for high relevance | `0.70` |
| `MEDIUM_RELEVANCE_THRESHOLD` | No | Score threshold for medium relevance | `0.40` |

---

## 2. Security Variables

| Variable | Required | Description | Notes |
|----------|----------|-------------|-------|
| `SECRET_KEY` | **Yes** | JWT signing secret | **Change from deployment default immediately** |
| `ALGORITHM` | No | JWT algorithm | `HS256` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | No | Access token lifetime | `30` |
| `REFRESH_TOKEN_EXPIRE_DAYS` | No | Refresh token lifetime | `7` |
| `SESSION_COOKIE_SECURE` | No | Require HTTPS for cookies | `true` in production |
| `SESSION_COOKIE_HTTPONLY` | No | Prevent JS access to cookies | `true` |
| `SESSION_COOKIE_SAMESITE` | No | CSRF protection | `lax` |
| `RATE_LIMIT_REQUESTS` | No | Max requests per window | `100` |
| `RATE_LIMIT_WINDOW` | No | Rate limit window (seconds) | `60` |

---

## 3. Optional Variables

| Variable | Required | Description | Example |
|----------|----------|-------------|---------|
| `REDIS_URL` | No | Redis connection string | `redis://:password@ep-xxx.redis.cache.amazonaws.com:6379/0` |
| `AI_TIMEOUT_SECONDS` | No | AI request timeout | `90` |
| `OLLAMA_CORS_ALLOW_ORIGINS` | No | Allowed origins for Ollama CORS | `http://localhost:3000` |

---

## 4. Variable Reference by Component

### Backend (FastAPI / uvicorn)

| Variable | Required | Purpose |
|----------|----------|---------|
| `DATABASE_URL` | **Yes** | PostgreSQL connection (Neon) |
| `SECRET_KEY` | **Yes** | JWT signature |
| `ENVIRONMENT` | No | Log context |
| `CREATE_ALL_ON_START` | No | Auto-migration toggle (should be `false` in production) |
| `AI_PROVIDER` | No | AI provider (ollama, openai, anthropic, etc.) |
| `AI_BASE_URL` | No | AI API endpoint |
| `AI_MODEL` | No | AI model name |
| `AI_TIMEOUT_SECONDS` | No | AI request timeout |
| `AI_FALLBACK_MODE` | No | Fallback behavior |
| `AI_PROXY_ALLOWED_HOSTS` | No | SSRF protection for AI proxy |
| `AI_ALLOWED_MODELS` | No | Restrict AI models |
| `BACKEND_CORS_ORIGINS` | No | CORS allowed origins |
| `MAX_JOB_AGE_DAYS` | No | Job age filtering |
| `HIGH_RELEVANCE_THRESHOLD` | No | AI scoring threshold |
| `MEDIUM_RELEVANCE_THRESHOLD` | No | AI scoring threshold |

### Frontend (Next.js / Vercel)

| Variable | Required | Purpose |
|----------|----------|---------|
| `VITE_API_URL` | Yes | Backend base URL | `https://jobpilot.onrender.com/api/v1` |

### Scheduler (GitHub Actions)

| Variable | Required | Purpose |
|----------|----------|---------|
| `RENDER_WEBHOOK_URL` | Yes | Backend webhook URL to trigger jobs |

---

## 5. Secret Management Workflow

1. **Generate `SECRET_KEY`:**
   ```bash
   python -c "import secrets; print(secrets.token_urlsafe(48))"
   ```

2. **Set in Render:** Use the Render dashboard's environment variable interface (never commit to repo)

3. **Set in Vercel:** Use the Vercel dashboard's Environment Variables interface

4. **Set in GitHub Actions:** Use the GitHub repository's Secrets interface

5. **Verify:** Check that variables appear in the deployed services

---

## 6. Database Connection Pooling

| Setting | Value | Reason |
|---------|-------|--------|
| Pool size | 5-10 | Neon free tier limits |
| Pool overflow | 10 | Allow burst connections |
| Pool pre-ping | `true` | Detect stale connections |
| Echo | `false` | No sensitive query logging |

---

## 7. Production Checklist

- [ ] `SECRET_KEY` generated and set in all environments
- [ ] `DATABASE_URL` set in Render
- [ ] `VITE_API_URL` set in Vercel
- [ ] `BACKEND_CORS_ORIGINS` configured for deployed frontend
- [ ] `CREATE_ALL_ON_START=false` (migrations are manual)
- [ ] `SESSION_COOKIE_SECURE=true`
- [ ] `SESSION_COOKIE_HTTPONLY=true`
- [ ] `RATE_LIMIT_REQUESTS` configured
- [ ] `AI_PROXY_ALLOWED_HOSTS` configured
- [ ] No secrets exposed in frontend bundles
- [ ] No secrets in GitHub repository

---

*Last updated: 2026-12-01*
*Generated as part of the Free Cloud Deployment verification mission.*
