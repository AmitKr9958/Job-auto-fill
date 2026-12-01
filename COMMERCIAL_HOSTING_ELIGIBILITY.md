# COMMERCIAL_HOSTING_ELIGIBILITY.md

## JobPilot Pro — Commercial Hosting Eligibility Audit

> Investigation of whether the current deployment is permitted for its intended commercial use, and evaluation of free alternatives.

---

## 1. Scope

This audit evaluates:
1. Whether the current deployment (Vercel Hobby + Render Free + Neon Free) is permitted for commercial use
2. Alternatives that are commercially permitted with free tiers
3. A migration plan for a fully free, commercial-compatible architecture

---

## 2. Current Deployment License Status

### Vercel Hobby (Frontend)

| Attribute | Status |
|-----------|--------|
| Plan | Vercel Hobby |
| Monthly cost | $0 |
| Commercial use permitted? | **❌ NO** |
| Credit card required? | No |
| Free tier limits | 100 GB transfer, 1M requests, 4 CPU hours |
| Terms citation | Vercel's free plan is for **non-commercial use only** |

**Impact:** If JobPilot Pro is intended to be a commercial product (which it is — the founder is building it as a business), the Vercel Hobby plan **does not permit commercial use**.

---

### Render Free (Backend)

| Attribute | Status |
|-----------|--------|
| Plan | Render Free Web Service |
| Monthly cost | $0 |
| Commercial use permitted? | ✅ YES |
| Credit card required? | No |
| Sleep behavior | Spins down after 15 minutes of inactivity |
| Limitations | 512 MB RAM, 0.1 CPU, 750 instance hours/month |

**Impact:** Render Free is commercially permitted. However, the service sleeps after 15 minutes of inactivity, which makes the backend unavailable for background jobs. This is a performance limitation, not a licensing issue.

---

### Neon Free (Database)

| Attribute | Status |
|-----------|--------|
| Plan | Neon Free PostgreSQL |
| Monthly cost | $0 |
| Commercial use permitted? | ✅ YES |
| Credit card required? | No |
| Persistence | Permanent (no expiry) |
| Storage | 1 GB |
| Limits | 100 CU-hours/month, 5 GB egress |

**Impact:** Neon Free is commercially permitted and suitable for the application.

---

## 3. License Summary

| Service | Commercial Use | Cost | Free Tier |
|---------|---------------|------|-----------|
| Vercel Hobby | ❌ NO | $0 | ✅ |
| Render Free | ✅ YES | $0 (sleeps) | ✅ |
| Neon Free | ✅ YES | $0 | ✅ |

**Overall:** The deployment is NOT commercially licensed because the Vercel Hobby plan prohibits commercial use.

---

## 4. Alternative Hosting Architectures

### Architecture A: Cloudflare Pages + Render (or Cloudflare Workers)

| Component | Service | Commercial | Free Tier | Notes |
|-----------|---------|-----------|-----------|-------|
| Frontend | Cloudflare Pages | ✅ | ✅ | Free tier: unlimited sites, 100k requests/day |
| Backend | Render Free | ✅ | ✅ (sleeps) | Free tier, 15 min sleep |
| Database | Neon Free | ✅ | ✅ | Permanent, 1 GB storage |
| Scheduler | GitHub Actions | ✅ | ✅ | 2,000 min/month free |

**Pros:**
- All components commercially permitted
- Total cost: $0
- No credit card required

**Cons:**
- Backend sleeps on Render Free
- Cloudflare Pages has 100k requests/day limit (main domain)
- Frontend build process needs adaptation

---

### Architecture B: Cloudflare Pages + Railway (or other Python hosts)

| Component | Service | Commercial | Free Tier | Notes |
|-----------|---------|-----------|-----------|-------|
| Frontend | Cloudflare Pages | ✅ | ✅ | Unlimited sites |
| Backend | Railway Free | ✅ | ⚠️ 15 min sleep | Similar to Render |
| Database | Neon Free | ✅ | ✅ | Permanent |
| Scheduler | GitHub Actions | ✅ | ✅ | 2,000 min/month free |

**Pros:**
- All components commercially permitted
- Total cost: $0

**Cons:**
- Railway exceeds the "free tier" spirit (auto-sleep, 15 min restart)
- Railway requires credit card for training

---

### Architecture C: Vercel Pro + Neon Free

| Component | Service | Commercial | Free Tier | Notes |
|-----------|---------|-----------|-----------|-------|
| Frontend | Vercel Pro | ✅ | ❌ $20/mo | Required for commercial |
| Backend | Render Free | ✅ | ✅ (sleeps) | Free tier |
| Database | Neon Free | ✅ | ✅ | Permanent |
| Scheduler | GitHub Actions | ✅ | ✅ | 2,000 min/month free |

**Pros:**
- Vercel Pro is the natural upgrade for commercial use
- Significant increase in limits (pro tier)

**Cons:**
- **$20/month** — not $0
- Does not meet the $0 budget goal

---

## 5. Recommendation

### For Commercial Use with $0 Monthly Cost

**Recommended:** Architecture A (Cloudflare Pages + Render)

| Component | Service | Justification |
|-----------|---------|---------------|
| Frontend | Cloudflare Pages | Commercially permitted, free tier |
| Backend | Render Free (or similar) | Commercially permitted, free tier (sleep limitation) |
| Database | Neon Free | Commercially permitted, free tier, permanent |
| Scheduler | GitHub Actions | Free tier, cron trigger |

---

### Migration Steps

1. **Pre-requisites:**
   - Create a Cloudflare Pages account (free)
   - Verify the current backend deployment (fix Render first)

2. **Frontend migration:**
   - Update `frontend/vite.config.ts` or `next.config.js` to set `VITE_API_URL`
   - Configure Cloudflare Pages build command for Next.js
   - Deploy to Cloudflare Pages
   - Update `VITE_API_URL` in Cloudflare Pages environment variables

3. **Backend migration:**
   - Create a new Render Web Service for the backend
   - Deploy the same code from `feature/production-hardening`
   - Update `VITE_API_URL` in Cloudflare Pages to point to new backend URL

4. **Database:**
   - Use existing Neon Free PostgreSQL (no change needed)

5. **Scheduler:**
   - Create `.github/workflows/scheduler.yml` in the repository
   - Add webhook configuration to Render

6. **Verification:**
   - Test all API endpoints on the new backend
   - Verify frontend calls work
   - Run end-to-end tests

---

## 6. Cloudflare Pages Free Tier Details

| Attribute | Value |
|-----------|-------|
| Monthly cost | $0 |
| Commercial use | ✅ Yes |
| Free tier limits | 100 GB bandwidth, 100k requests/day |
| Sleep behavior | No (always-on) |
| Custom domain | ✅ Yes |
| HTTPS | ✅ Yes |
| Build limits | 100 deployments/month, 1 concurrent build |

**Verdict:** Cloudflare Pages is suitable for the frontend.

---

## 7. Cloudflare Workers Alternative

Cloudflare Workers is also commercially permitted and free, but it cannot run Python/FastAPI directly. It would require:
- Re-implementing the backend in JavaScript/TypeScript
- Or using a worker that executes Python via WebAssembly (complex, not recommended)

**Verdict:** Not suitable for the current backend implementation without significant changes.

---

## 8. Final Recommendation

| Decision | Recommendation |
|----------|---------------|
| Frontend | **Cloudflare Pages** (free, commercial) |
| Backend | **Render Free** (free, commercial, sleeps) |
| Database | **Neon Free** (free, commercial, permanent) |
| Scheduler | **GitHub Actions** (free, cron) |
| **Total cost** | **$0/month** |

---

*Last updated: 2026-12-01*
*Generated as part of the Independent Production Deployment Verification & Commercial Readiness Audit*
