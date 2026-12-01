# FREE_TIER_PROVIDER_COMPARISON.md

## Free Hosting Provider Comparison — JobPilot Pro

This document compares free hosting providers for the AI JobPilot Pro deployment, selecting the combination that achieves a $0 monthly cost.

---

## 1. Provider Comparison Summary

| Provider | Service | Free Cost | Credit Card? | Free Limits | Expiry? | Sleep? | Unlimited Projects? | Commercial Use? |
|----------|---------|-----------|-------------|-------------|---------|--------|---------------------|-----------------|
| **Vercel** | Hobby (Frontend) | $0 | No | 100 GB transfer, 1M req, 4 CPU-hrs | No | Yes (scaling) | Yes | ⚠️ Not allowed |
| **Cloudflare** | Workers | $0 | No | 100k req/day, 10ms CPU | No | Yes | Yes | Yes |
| **Render** | Web service | $0 | No | 512 MB, 750 hrs, 5 GB bandwidth | No | 15 min idle | Yes | Yes |
| **Render** | Postgres | $0 (30 days) | No | 256 MB, 1 GB | **Yes (30d)** | No | No (1 per workspace) | Yes |
| **Neon** | PostgreSQL | $0 | No | 100 CU-hrs, 1 GB storage, 5 GB egress | **No** | Yes (5 min) | Yes (100 projs) | Yes |
| **Supabase** | PostgreSQL | $0 | No | 500 MB DB, 1 GB storage | **Yes (7d idle)** | Yes (1 wk) | Yes (2 active) | Yes |

### Legend

- **⚠️ Not allowed** = Commercial use is prohibited on the free tier
- **Yes (30d)** = Data expires 30 days after creation
- **Yes (7d)** = Paused after 7 days of inactivity
- **Yes (5 min)** = Scales to zero after 5 min idle

---

## 2. Detailed Provider Analyses

### 2.1 Vercel (Hobby)

| Attribute | Detail |
|-----------|--------|
| **Pricing** | $0/month |
| **Credit card required** | No |
| **Limits** | 100 GB fast data transfer, 1M CDN requests, 1M function invocations, 4 hours active CPU, 360 GB-hr provisioned memory, 1 GB blob storage |
| **Sleep behavior** | Serverless functions scale to zero; cold start on activation |
| **Expiration** | No (permanent) |
| **Commercial use** | ⚠️ **Not allowed** (non-commercial only) |
| **Build limits** | 100 deployments/day, 1 concurrent build, 45 min build max |
| **Data retention** | Runtimes logs: 1 hour |

**Verdict:** Excellent for frontend (Next.js). The non-commercial restriction is a significant limitation for a commercial product.

---

### 2.2 Cloudflare Workers

| Attribute | Detail |
|-----------|--------|
| **Pricing** | $0/month (Free plan) |
| **Credit card required** | No |
| **Limits** | 100,000 requests/day, 10ms CPU per request, 128 MB memory, 64 MiB worker size |
| **Sleep behavior** | Scales to zero on idle |
| **Expiration** | No (permanent) |
| **Commercial use** | ✓ Allowed |
| **Cron triggers** | 5 per account |
| **D1/D1 SQL** | 5 GB storage, 5M rows read/day, 100K rows written/day |

**Verdict:** Not suitable for a Python/FastAPI backend. Workers run on Cloudflare's edge network and use WASM, not Python.

---

### 2.3 Render Free

| Attribute | Detail |
|-----------|--------|
| **Pricing** | $0/month (Web service), $0 (Postgres for 30 days) |
| **Credit card required** | No |
| **Limits** | 512 MB RAM, 0.1 CPU, 750 instance hours/month, 5 GB bandwidth |
| **Sleep behavior** | Spins down after 15 minutes of inactivity |
| **Expiration** | No (web services), **Yes for Postgres (30 days)** |
| **Commercial use** | ✓ Allowed |
| **Background workers** | ❌ No free plan |
| **Cron jobs** | ❌ No free plan |
| **Backups** | ❌ No automatic backups |

**Verdict:** Good for the backend, but Postgres expires after 30 days. Also, web services sleep, which affects APScheduler reliability.

---

### 2.4 Render Postgres

| Attribute | Detail |
|-----------|--------|
| **Pricing** | $0/month for 30 days |
| **Credit card required** | No |
| **Limits** | 256 MB RAM, 1 GB storage, 100 connections |
| **Expiration** | **Yes — 30 days after creation** |
| **Grace period** | 14 days to upgrade |
| **Backups** | None |
| **Connection pooling** | ❌ Not supported |

**Verdict:** Useful for 30-day testing, but not suitable for permanent deployment.

---

### 2.5 Neon Free

| Attribute | Detail |
|-----------|--------|
| **Pricing** | $0/month (permanent) |
| **Credit card required** | No |
| **Limits** | 100 projects, 100 CU-hours/project/month, 1 GB storage per project (20 GB total), 5 GB egress per project |
| **Expiration** | No — permanent free plan |
| **Sleep behavior** | Scales to zero after 5 min idle |
| **Autoscaling** | Up to 2 CU (8 GB RAM) |
| **Backups** | 1 manual snapshot, 6 hours instant restore |
| **Commercial use** | ✓ Allowed |
| **Global availability** | 25+ regions |

**Verdict:** The best free PostgreSQL provider. Permanent, no expiry, no credit card, generous enough for this application.

---

### 2.6 Supabase Free

| Attribute | Detail |
|-----------|--------|
| **Pricing** | $0/month (permanent) |
| **Credit card required** | No |
| **Limits** | 500 MB DB, 2 active projects, 5 GB egress, 1 GB file storage |
| **Expiration** | Paused after 1 week of inactivity |
| **Commerical use** | ✓ Allowed |
| **Backups** | None |

**Verdict:** Good provider, but 500 MB database is too small for a real application. Free projects pause after 1 week.

---

## 3. Final Recommendation

### Best Combination for $0 Deployment

| Service | Provider | Plan | Role |
|---------|----------|------|------|
| **Frontend** | Vercel | Hobby | Next.js hosting |
| **Backend** | Render | Free Web Service | FastAPI hosting |
| **Database** | Neon | Free PostgreSQL | Persistent storage |
| **Scheduler** | GitHub Actions | Free | Cron jobs |
| **Storage** | Neon Object Storage | Free (5 GB) | File storage |

### Why This Combination?

1. **Zero monthly cost** — All services are free with no credit card required
2. **Permanent database** — Neon Free is permanent (not 30-day expiring)
3. **Production-ready frontend** — Vercel Hobby is the best free Next.js host
4. **Lightweight scheduler** — GitHub Actions is free and reliable
5. **Reasonable limits** — Sufficient for a startup-scale job search application

### Limitations and Limitations

| Issue | Mitigation |
|-------|------------|
| Neon 1 GB storage limit | Monitor usage; compress/resume as needed |
| Render sleep (15 min) | Scheduled jobs run via GitHub Actions |
| Vercel non-commercial restriction | ⚠️ If the product becomes commercial, upgrade to Vercel Pro ($20/mo) |
| APScheduler can't run 24/7 | Use GitHub Actions as a scheduled job executor |
| Render requires card after 30 days (optional) | Deploy to Vercel for frontend; backend remains free |

---

## 4. Deployment Cost Control Checklist

| Item | Confirmed |
|------|-----------|
| Vercel Hobby | ✅ Free, no card, no trial |
| Render Free Web | ✅ Free, no card, no trial |
| Neon Free PostgreSQL | ✅ Free, permanent, no card, no trial |
| GitHub Actions | ✅ Free, 2,000 min/month included |
| Neon Object Storage | ✅ Free (5 GB included) |
| **Total estimated cost** | **$0/month** |

---

*Generated as part of the Free Cloud Deployment verification mission.*
