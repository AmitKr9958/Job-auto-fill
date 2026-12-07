# JobPilot Pro — Vercel Frontend Deployment Readiness

**Target Vercel Project:** `job-auto-fill-frontend` (`prj_8yqrIgiaoXmZelayiblX5VZ0j2sH`, team `team_8FwZlJizSj5Nt1XjVsKGOncY`)  
**Repository & Branch:** `AmitKr9958/Job-auto-fill` (`feature/production-hardening`)  
**Verified Preview Deployment (at `c10e9f4`):** `dpl_Ekvp6qW3n9Trox5g3veNU1dQXtiQ` — **`READY`**  
**Verified Preview URL (`c10e9f4`):** `https://job-auto-fill-frontend-3k1cwnc27-amitkr9958-4959s-projects.vercel.app`  
**Protected Separate App (Untouched):** `jobpilot-pro.vercel.app`  
**Verdict:** **PASS (Preview Deployment READY, HTTP 200 & Security Headers Verified)** | **Live Preview ↔ Render E2E: BLOCKED (Render unreachable)**

---

## 1. Vercel Project & Environment Verification (via Vercel MCP)
- **Git Integration & Branch Config:** `job-auto-fill-frontend` builds Next.js (`16.5.0`) directly from `AmitKr9958/Job-auto-fill`, preview branch `feature/production-hardening`.
- **Environment Variables (`filter_project_envs`):**
  - `NEXT_PUBLIC_API_URL` (`plain`, target `preview`, `gitBranch: feature/production-hardening`) = `https://jobpilot-pro-api-staging.onrender.com`
  - `hiddenProductionEnvCount`: `0`
- **Access & Protection:** `ssoProtection.enabled: true` (`all_except_custom_domains`); `passwordProtection.enabled: false`.
- **Live Fetch Verification (`web_fetch_vercel_url` on `dpl_Ekvp6qW3n9Trox5g3veNU1dQXtiQ/login`):**
  - Status: **`200 OK`** (`text/html; charset=utf-8`)
  - `Content-Security-Policy`: `default-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'; img-src 'self' data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self' https://jobpilot-pro-api-staging.onrender.com http://127.0.0.1:11435 http://localhost:11435; worker-src 'self' blob:`
  - Security Headers Confirmed: `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: geolocation=(), microphone=(), camera=()`, `X-Robots-Tag: noindex`.
- **Local Staging Build Parity (`task-2187` & `task-2212`):** `tsc.cmd --noEmit` (`EXIT=0`), `next build` (`11/11` routes), `STATIC_LOCAL=0`, `SERVER_LOCAL=0`, `STATIC_STAGING=1`.

---

## 2. Outstanding Live Integration Check
Once `srv-dc9ea4rm8hqs7394h6gg` is recovered on Render (see [RENDER_STAGING_ACCEPTANCE.md](file:///C:/Users/amitk/jobpilot-pro/docs/RENDER_STAGING_ACCEPTANCE.md)), trigger/inspect the latest preview deployment for `feature/production-hardening` and run full synthetic user signup, login, resume upload/download, job match, and application tracking against the preview URL. *(Vercel `200 OK` confirms frontend bundle & CSP, not live backend API integration.)*
