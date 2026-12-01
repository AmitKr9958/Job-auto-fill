# FREE DEPLOYMENT GUIDE

**AI JobPilot Pro — zero-mandatory-cost deployment architecture**

**Date:** 2026-12-01 (updated)

---

## 1. Architectural principle

The application is deployable without mandatory paid hosting or infrastructure.

- **Frontend:** Vercel (Hobby) — free tier
- **Backend:** Render (Free Web Service, sleeping) — free tier
- **PostgreSQL:** Neon — free 1 GB tier (permanent, no expiry)
- **Scheduler:** GitHub Actions — free tier
- **AI provider:** Ollama (local, free) — `gemma4:12b`
- **Extension:** Unpacked Chrome load from GitHub release
- **Cloud storage:** Neon Object Storage (free 5 GB tier)

**Monthly mandatory cost: $0.**

---

## 2. Prerequisites (all free)

1. GitHub account
2. Neon (PostgreSQL) free account
3. Vercel (Next.js) free account
4. Render (backend) free account
5. GitHub Actions (built-in with GitHub)
6. Google Chrome (for extension install)

---

## 3. Prerequisites checklist

- [ ] GitHub account created
- [ ] Neon project created; `DATABASE_URL` noted
- [ ] Vercel account created
- [ ] Render account created
- [ ] GitHub Actions secrets configured (RENDER_WEBHOOK_URL)
- [ ] GitHub repo `AmitKr9958/Job-auto-fill` has branch `feature/production-hardening`

---

## 4. Environment variables (production)

| Variable | Required | Example |
|---|---|---|
| `DATABASE_URL` | Yes | `postgresql+psycopg2://jobpilot_test:***@<neon-host>:5432/jobpilot_test` |
| `REDIS_URL` | No | `redis://:password@<redis-host>:6379/0` |
| `SECRET_KEY` | Yes | `<random 32+ char>` (generate: `python -c "import secrets; print(secrets.token_urlsafe(48))"`) |
| `ENVIRONMENT` | No | `production` |
| `CREATE_ALL_ON_START` | No | `false` |
| `AI_PROVIDER` | No | `ollama` |
| `AI_BASE_URL` | No | `http://127.0.0.1:11434/v1` |
| `AI_MODEL` | No | `gemma4:12b` |
| `AI_FALLBACK_MODE` | No | `template` |
| `AI_PROXY_ALLOWED_HOSTS` | No | `127.0.0.1,localhost,::1` |
| `AI_ALLOWED_MODELS` | No | (empty) |
| `BACKEND_CORS_ORIGINS` | No | `http://localhost:3000,https://your-domain.vercel.app` |

---

## 5. Deployment steps (generic)

### 5.1 PostgreSQL (Neon)

1. Sign up at Neon → Create Project → `jobpilot`
2. Copy the `DATABASE_URL` (include password)
3. Run migrations:
   ```bash
   alembic -c backend/app/db/migrations/alembic.ini upgrade head
   ```

### 5.2 Backend (Render)

1. Create a new Web Service → connect the GitHub repo
2. Set build command:
   ```bash
   cd backend && pip install -r requirements.txt
   ```
3. Set start command:
   ```bash
   uvicorn app.main:app --host 0.0.0.0 --port $PORT
   ```
4. Add environment variables (`DATABASE_URL`, `SECRET_KEY`, etc.)
5. Deploy

### 5.3 Frontend (Vercel)

1. Create a new Project → import the GitHub repo
2. Set Root Directory: `frontend`
3. Build command:
   ```bash
   npm run build
   ```
4. Output directory:
   ```bash
   .next
   ```
5. Add environment variables (`BACKEND_CORS_ORIGINS`, etc.)
6. Deploy
7. Enable Preview Deployments
8. Verify deployed site

### 5.4 Frontend (Cloudflare Pages)

1. Create a Workers & Pages project → Connect to Git
2. Set framework preset: Next.js
3. Set build output directory: `.next`
4. Add environment variables
5. Deploy

---

## 6. Verify health

| Endpoint | Expected response |
|---|---|
| Frontend `/` | HTML dashboard |
| Backend `/api/v1/health` | `{"service": "AI JobPilot Pro", "database": "ok", "environment": "production"}` |

### Backend health check
```bash
curl https://<backend-url>/api/v1/health
```

---

## 7. Scheduler (GitHub Actions)

Create `.github/workflows/scheduler.yml`:

```yaml
name: Scheduled Jobs

on:
  schedule:
    - cron: '0 */6 * * *'
  workflow_dispatch:

jobs:
  refresh-saved-jobs:
    runs-on: ubuntu-latest
    steps:
      - name: Trigger refresh
        run: |
          curl -X POST \
            -H "Authorization: Bearer ${{ secrets.RENDER_WEBHOOK_URL }}" \
            -H "Content-Type: application/json" \
            -d '{"task_type": "refresh_saved_jobs"}' \
            ${{ secrets.RENDER_WEBHOOK_URL }}
```

---

## 8. Rollback

| Component | Rollback method |
|---|---|
| Vercel | Revert to previous deployment in the dashboard |
| Render | Rollback to previous deployment in the dashboard |
| Neon | Scale down / WAL archival provides point-in-time recovery |

---

## 9. Backup strategy

```bash
# Local dump (if using local Postgres)
pg_dump -h 127.0.0.1 -U jobpilot_test -d jobpilot_test > backup_$(date +%F).sql

# Neon provides WAL-based point-in-time recovery (PITR)
```

---

## 10. Extension distribution (free)

1. Build the extension:
   ```bash
   cd extension && npm run build
   ```
2. Zip the `dist/` directory (excluding secrets)
3. Upload to GitHub Releases
4. Local install (Chrome):
   - Open `chrome://extensions/`
   - Enable "Developer mode"
   - Click "Load unpacked" → select `dist/`

---

## 11. Daily operations

- **Health checks:** Backend `/api/v1/health`
- **Backups:** Daily UTC 00:00 (automatic on Neon)
- **Monitoring:** None (free tier); manual health check via browser
- **Rollback:** Provider dashboard "Previous deploys"

---

## 12. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `DATABASE_URL` auth error | Wrong password / host | Verify Neon connection string |
| `SECRET_KEY` not set | Missing env var | Generate and set a new key |
| Extension not loading | Not loaded unpacked | Go to `chrome://extensions/` → Load unpacked |
| CORS error | Frontend origin mismatch | Set `BACKEND_CORS_ORIGINS` to the frontend domain |

---

## 13. Cost summary

| Service | Plan | Cost |
|---|---|---|
| Vercel | Hobby | $0 |
| Render | Free Web Service | $0 |
| Neon | Free PostgreSQL | $0 |
| GitHub Actions | Standard | $0 |
| Neon Object Storage | Free | $0 |
| **Total** | | **$0/month** |

---

*Last updated: 2026-12-01*
