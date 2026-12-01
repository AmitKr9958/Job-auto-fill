# FREE_TIER_COST_AND_LIMITS.md

## JobPilot Pro — Free-Tier Cost & Usage Limits

> Complete reference for all free-tier costs, limits, and quota exhaustion behavior.

---

## 1. Summary

| Service | Plan | Monthly Cost | Credit Card? | Expiration? |
|---------|------|--------------|--------------|-------------|
| Vercel | Hobby (Frontend) | $0 | No | No |
| Render | Free Web Service | $0 | No | No |
| Neon | Free PostgreSQL | $0 | No | No (permanent) |
| GitHub Actions | Standard | $0 (2,000 min/month) | No | No |
| Neon Object Storage | Free | $0 (5 GB included) | No | No |
| **Total** | | **$0/month** | | |

---

## 2. Vercel Hobby (Frontend)

| Attribute | Value |
|-----------|-------|
| Monthly cost | $0 |
| Credit card required | No |
| Free tier | Hobby |
| Usage limits | 100 GB transfer, 1M requests, 4 CPU hours/month |
| Background processing | ❌ No (serverless) |
| Sleep behavior | Scales to zero on idle |
| Expiration | No |
| Commercial use | ⚠️ **Not allowed** (non-commercial only) |
| Custom domain | ✅ Yes |
| HTTPS | ✅ Yes |
| Content delivery | ✅ Global CDN |

### What Happens at Quota Exhaustion

- **Transfer quota exceeded:** 404 error, site goes offline
- **Requests quota exceeded:** Requests rejected, 429 error
- **CPU hours exceeded:** Functions cold-start, slower performance

---

## 3. Render Free (Backend)

| Attribute | Value |
|-----------|-------|
| Monthly cost | $0 |
| Credit card required | No |
| Free tier | Free Web Service |
| Usage limits | 512 MB RAM, 0.1 CPU, 750 instance hours/month |
| Background processing | ❌ No (web service only) |
| Sleep behavior | Spins down after 15 minutes of inactivity |
| Expiration | No |
| Custom domain | ✅ Yes |
| HTTPS | ✅ Yes |

### What Happens at Quota Exhaustion

- **Instance hours exceeded:** Service goes offline
- **Sleep (inactive):** Responsive on next request (cold start)
- **Memory limit:** 512 MB → service crashes if exceeded

### Sleep Behavior Details

| Behavior | Detail |
|----------|--------|
| **Inactivity timeout** | 15 minutes |
| **Startup time** | 10-30 seconds (cold start) |
| **Impact on scheduler** | Must use external scheduler (GitHub Actions) |
| **Impact on user** | Initial requests may be delayed |

---

## 4. Neon Free (PostgreSQL)

| Attribute | Value |
|-----------|-------|
| Monthly cost | $0 |
| Credit card required | No |
| Free tier | Free (permanent) |
| Usage limits | 100 CU-hours/project/month, 1 GB storage, 5 GB egress |
| Sleep behavior | Scales to zero after 5 minutes idle |
| Expiration | **No** — permanent free tier |
| Custom domain | ❌ No (required for database) |
| HTTPS | ✅ Yes (SSL/TLS) |
| backups | Automated (WAL archival) |

### What Happens at Quota Exhaustion

- **Compute pause:** Suspends after 5 min idle, resumes on next connection
- **Storage quota exceeded:** Error on write; must delete data
- **CU-hours exhausted:** Suspend until next billing cycle (monthly)

### Storage Limits

| Storage Type | Limit |
|--------------|-------|
| Database row storage | 1 GB |
| WAL storage (forever free) | 1 GB |
| Snapshots | 1 automatic + point-in-time |
| Restores | Instant (within 6 hours) |

### Key Benefit

**Neon Free is permanent** — unlike Render Postgres (30-day expiry).

---

## 5. GitHub Actions (Scheduler)

| Attribute | Value |
|-----------|-------|
| Monthly cost | $0 (2,000 minutes/month) |
| Credit card required | No |
| Frequency limit | 2,000 minutes/month |
| Workflow run limit | Unlimited (but subject to minutes) |
| Execution timeout | 6 hours per run |

### What Happens at Quota Exhaustion

- **Minutes exhausted:** Workflow skipped until next month
- **Schedule not run:** Will run next month's quota
- **Running workflows at 6 hours:** Auto-killed

### Recommended Schedule

| Schedule | Cost | Notes |
|----------|------|-------|
| Every 6 hours | 4 × 1 min = 4 min/month | ✅ Well within limits |
| Every hour | 24 × 1 min = 24 min/month | ✅ Well within limits |
| Every minute | 60 × 1 min = 60 min/month | ✅ Within limits |

---

## 6. Neon Object Storage (Free Tier)

| Attribute | Value |
|-----------|-------|
| Monthly cost | $0 |
| Credit card required | No |
| Free tier | 5 GB included |
| Storage limit | 5 GB |
| Bandwidth | 5 GB egress included |

### What Happens at Quota Exhaustion

- **Storage exceeded:** Errors on upload
- **Bandwidth exceeded:** Additional egress billed ($0.05/GB over 5 GB)

---

## 7. Cost Protection Checklist

| Item | Confirmed |
|------|-----------|
| Vercel Hobby | ✅ $0, no card |
| Render Free | ✅ $0, no card |
| Neon Free | ✅ $0, no card, permanent |
| GitHub Actions | ✅ $0, 2,000 min/month |
| Neon Object Storage | ✅ $0, 5 GB included |
| **Total** | **$0/month** |

---

## 8. Monitoring Your Usage

| Service | How to Monitor |
|---------|----------------|
| Vercel | Dashboard → Usage |
| Render | Dashboard → Usage |
| Neon | Dashboard → Usage |
| GitHub Actions | Actions → Usage |
| Neon Storage | Neon dashboard → Storage |

### Warning Thresholds

| Service | Warning | Critical |
|---------|---------|----------|
| Neon storage | 80% (800 MB) | 100% (1 GB) |
| Neon compute | 80% CU-hours | 100% CU-hours |
| GitHub Actions | 80% (1,600 min) | 100% (2,000 min) |
| Render | 80% (600 hrs) | 100% (750 hrs) |

---

## 9. Upgrading When Needed

| Service | When to Upgrade |
|---------|-----------------|
| Vercel | When commercial revenue starts (Vercel Pro: $20/mo) |
| Render | When instance hours exceeded (Experience plan) |
| Neon | When storage exceeded (Standard tier) |
| GitHub Actions | When minutes exceeded (Higher limits) |

**Note:** Upgrading to paid tiers is only needed if the app's usage grows beyond free limits.

---

## 10. Known Limitations

| Limitation | Workaround |
|------------|------------|
| Neon 1 GB storage | Compress data, delete old records, or upgrade |
| Render sleep (15 min) | Use GitHub Actions for scheduled jobs |
| Vercel non-commercial | Upgrade to Vercel Pro when revenue starts |
| Neon compute pause (5 min idle) | Not a problem for app users (connections are persistent) |
| Render 512 MB RAM | Optimize queries, avoid large in-memory caches |

---

## 11. Monthly Cost Summary

| Service | Current Cost | Future Cost |
|---------|--------------|-------------|
| Vercel Hobby | $0 | $0 (until commercial) |
| Render Free | $0 | $0 |
| Neon Free | $0 | $0 (until 1 GB storage exceeded) |
| GitHub Actions | $0 | $0 (until 2,000 min exceeded) |
| Neon Object Storage | $0 | $0 (until 5 GB exceeded) |
| **Total** | **$0** | **$0** |

---

*Last updated: 2026-12-01*
*Generated as part of the Free Cloud Deployment verification mission.*
