# DEPLOYMENT_ARCHITECTURE.md

## JobPilot Pro — Free Cloud Deployment Architecture

> This document describes the target cloud architecture for deploying AI JobPilot Pro on free tiers, with a monthly infrastructure cost of $0.

---

## 1. Architecture Overview

```
┌─────────────┐         ┌──────────────┐         ┌──────────────┐         ┌──────────────┐
│   User /    │ ─ ─ ─ │   Vercel     │ ─ ─ ─ │  Backend API   │ ─ ─ ─ │   Neon Free    │
│  Chrome Ext │         │  (Next.js)   │         │  (FastAPI)     │         │  PostgreSQL    │
└─────────────┘         └──────────────┘         └──────────────┘         └──────────────┘
        │                       │                      │                      │
        │  (extension)          │  (HTTPS CDN)         │  (HTTPS API)         │  (Postgres)
        │                       │                      │                      │
        └───────────────────────┴──────────────────────┴──────────────────────┘
                                │
                                ▼
                     Background processing: APScheduler runs
                     inside the backend process (sleeping on free tier)
```

### Component Mapping

| Component | Deployment Target | Free Service | Status |
|-----------|-------------------|--------------|--------|
| Frontend (Next.js) | Vercel Hobby | Vercel | ✅ Feasible |
| Backend (FastAPI) | Render Free / PythonAnywhere | Render / PythonAnywhere | ⚠️ See notes |
| Database | Neon Free PostgreSQL | Neon | ✅ Feasible |
| Scheduler | GitHub Actions cron | GitHub Actions | ✅ Feasible |
| File storage | Neon Object Storage (free 5 GB) | Neon | ✅ Feasible |
| Chrome extension | Chrome Web Store (free) | Chrome Web Store | ✅ Feasible |

---

## 2. Decision: Why This Architecture

### Candidate Evaluation

| Provider | Frontend | Backend | Database | Cost | Notes |
|----------|----------|---------|----------|------|-------|
| **Vercel Hobby** | ✅ Next.js | ❌ N/A | ❌ N/A | $0 | Free, no card, but non-commercial use only |
| **Cloudflare Pages/Wr** | ✅ Static | ❌ WASM only | ❌ N/A | $0 | Won't run FastAPI |
| **Render Free** | ❌ (Starter) | ⚠️ 15 min sleep | ❌ N/A | $0 | No paid fallback; backend sleeps |
| **Neon Free** | ❌ N/A | ❌ N/A | ✅ PostgreSQL | $0 | Permanent, no expiry, scales to zero |
| **Supabase Free** | ❌ N/A | ❌ N/A | ⚠️ 500 MB | $0 | Pauses after 1 week idle |

### Recommendation Summary

| Decision | Recommended Service | Why |
|----------|--------------------|-----|
| **Frontend** | Vercel Hobby | Free, Next.js-compatible, global CDN, no card |
| **Backend** | Render Free (main deploy) or PythonAnywhere | Free Python hosting for FastAPI; sleeps on idle |
| **Database** | Neon Free PostgreSQL | Permanent free, no expiry, scales to zero |
| **Scheduler** | GitHub Actions cron | Free, triggers authenticated API endpoints |
| **File storage** | Neon Object Storage (free tier) | 5 GB included |

### Key Architectural Decisions

1. **Database**: Neon Free PostgreSQL is the only free tier that persists data indefinitely without expiry. Render Free Postgres expires after 30 days.

2. **Backend sleep behavior**: Free Python hosting platforms sleep after inactivity (15 min for Render). APScheduler will not run reliably. We address this with:
   - GitHub Actions cron jobs that trigger authenticated API endpoints
   - The backend remains responsive when the user manually triggers actions
   - Scheduled jobs execute on-demand via GitHub Actions

3. **Frontend hosting**: Vercel Hobby is the best free Next.js host. It's free with generous limits (100 GB transfer, 1M requests/month).

4. **Security**: No credentials are hardcoded. All secrets are set through provider environment variable interfaces.

---

## 3. Data Flow Diagram

```
User → Vercel (HTTPS CDN + Next.js) → Render (FastAPI backend) → Neon (PostgreSQL)
   │                                                              │
   │                                                              ▼
   │                                                    APScheduler (sleeping on idle)
   │                                                              │
   │                                                              ▼
   │                                                    GitHub Actions cron
   │                                                              │
   │                              Chrome Extension (local) ──────┘
   │                              (configured to point at deployed backend)
```

---

## 4. Deployment Model Comparison

### Option A: Vercel + Neon + Render

| Aspect | Detail |
|----------|--------|
| Frontend | Vercel Hobby (Next.js) |
| Backend | Render Free (FastAPI) |
| Database | Neon Free PostgreSQL |
| Scheduler | GitHub Actions |
| **Monthly cost** | $0 |
| **Persistence** | Neon (permanent) |
| **Dependencies** | 4 provider accounts |

### Option B: Vercel + Railway Free + Neon

| Aspect | Detail |
|----------|--------|
| Frontend | Vercel Hobby |
| Backend | Railway Free (Python) |
| Database | Neon Free |
| **Monthly cost** | $0 |
| **Persistence** | Neon |

### Option C: PythonAnywhere + Neon

| Aspect | Detail |
|----------|--------|
| Frontend | Vercel Hobby |
| Backend | PythonAnywhere Free |
| Database | Neon Free |
| **Monthly cost** | $0 |

**Recommendation**: Option A — Vercel + Neon + Render Free. This is the most reliable combination of services that are genuinely free and don't require a credit card.

---

## 5. Free-Tier Constraint Summary

| Service | Free Limit | Implication |
|---------|-----------|-------------|
| Vercel Hobby | 100 GB transfer, 1M requests, 4 CPU hrs | Frontend is fine for this app |
| Neon Free | 100 CU-hrs, 1 GB storage, 5 GB egress, 100 projects | 100 CU-hrs ≈ 0.1 CU × 1000 hours; sufficient for light use |
| Render Free | 512 MB RAM, 750 instance hours, 5 GB bandwidth | Backend sleeps after 15 min idle |
| GitHub Actions | 2,000 min/month, 100 GB storage | Scheduler runs are lightweight |

### What Happens at Quota Exhaustion

| Service | Behavior at Limit |
|---------|------------------|
| Neon | Compute suspends until next billing period; data persists |
| Render | Web service sleeps; resumes on next request |
| GitHub Actions | Workflow skipped until next month's free minutes |

---

## 6. Security Architecture

- All credentials stored in provider environment variable interfaces
- No secrets in GitHub repository or static files
- HTTPS enforced with SSL/TLS
- CORS configured for specific frontend origin
- JWT tokens with short expiry (30 min access, 7 day refresh)
- PostgreSQL user with least-privilege database access
- Scheduler endpoints require authentication

---

*Last updated: 2026-12-01*
*Generated as part of the Free Cloud Deployment verification mission.*
