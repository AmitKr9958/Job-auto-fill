# JobPilot Pro — Frontend Production Readiness (`frontend/`)

**Framework:** Next.js `16.5.0` (App Router, Turbopack), React `19.3.1`, TypeScript `5.x`  
**Build & Typecheck:** `tsc.cmd --noEmit` (`EXIT=0`), `next build` (`11/11` routes, `NEXT_PUBLIC_API_URL=https://jobpilot-pro-api-staging.onrender.com`)  
**Bundle Secret/URL Hygiene Scan:** `STATIC_LOCAL=0`, `SERVER_LOCAL=0`, `STATIC_STAGING=1`

---

## 1. Hardening Improvements Implemented & Verified
1. **Fail-Closed Build & CSP Config ([next.config.js](file:///C:/Users/amitk/jobpilot-pro/frontend/next.config.js)):** Enforces `isProd` during `next build` regardless of shell `NODE_ENV`, requires explicit HTTPS `NEXT_PUBLIC_API_URL` without path segments/credentials (unless `ALLOW_INSECURE_LOCAL_API=true`), emits production `Content-Security-Policy`, HSTS, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, and `Referrer-Policy`.
2. **Auth, Session Expiry & Logout Safety ([api.ts](file:///C:/Users/amitk/jobpilot-pro/frontend/src/lib/api.ts), [auth.tsx](file:///C:/Users/amitk/jobpilot-pro/frontend/src/lib/auth.tsx), [login/page.tsx](file:///C:/Users/amitk/jobpilot-pro/frontend/src/app/login/page.tsx), [signup/page.tsx](file:///C:/Users/amitk/jobpilot-pro/frontend/src/app/signup/page.tsx)):**
   - Treats malformed JWTs as expired in `isTokenExpired`, deduplicates parallel `401` expiry redirects via `pendingExpiredRedirect` and `expiredRedirect` (`?reason=expired&next=...`), and preserves `?next=` cleanly while blocking backslash `\\` open-redirect tricks.
   - `signOut()` uses `keepalive: true` on `POST /api/v1/auth/logout`, clears JWT/companion tokens, and resets `setHostedAIConsent(false)` so hosted consent never leaks across shared browser users.
   - `signup` checks `!session.access_token` when `EMAIL_VERIFICATION_REQUIRED=true`, showing an inbox-verification confirmation instead of entering a `/overview` 401 redirect loop.
3. **Crash & 404 Boundaries ([error.tsx](file:///C:/Users/amitk/jobpilot-pro/frontend/src/app/error.tsx), [not-found.tsx](file:///C:/Users/amitk/jobpilot-pro/frontend/src/app/not-found.tsx)):** Added App Router error boundary with retry/navigation recovery and branded 404 route.
4. **Core Workflow Fixes ([jobs/page.tsx](file:///C:/Users/amitk/jobpilot-pro/frontend/src/app/jobs/page.tsx), [resume/page.tsx](file:///C:/Users/amitk/jobpilot-pro/frontend/src/app/resume/page.tsx), [applications/page.tsx](file:///C:/Users/amitk/jobpilot-pro/frontend/src/app/applications/page.tsx), [settings/page.tsx](file:///C:/Users/amitk/jobpilot-pro/frontend/src/app/settings/page.tsx)):**
   - Fixed `jobs` pagination reset on search/discovery, corrected `Next` boundary (`page * 25 >= totalJobs`), added previous-page recovery button on empty pages, wired `Interview prep` fallback to `POST /api/v1/ai/interview-prep`, and disabled `Match`/`Track` buttons during active requests.
   - Fixed `resume` coercion bug where `0` years of experience became `null`.
   - Fixed `applications` CSV export (`document.body` mount + deferred URL revoke + `=+-@` formula prefix neutralization) and `Record submission` disable condition.
   - Persisted companion token on input change in `settings` and passed `hosted_consent` on `POST /api/v1/ai/test`.

---

## 2. Playwright E2E, Multi-Viewport & Keyboard Verification
Executed against live `next start` + FastAPI + PostgreSQL 17 + Companion (`task-2187`, `0` console errors, `0` page errors, `0` unexpected HTTP 4xx/5xx):
- **End-to-End Browser Suite:** `deep_link_redirect` (`?next=%2Fjobs` with zero pre-login 401s), `signup`, `resume_upload_sections_download` + `JPR1` verification, `profile_save`, `jobs_match_ai` (save/unsave/resave, Match, Orion Assistant, Cover letter), `applications_workflow` (Screening → Mark reviewed → Record submission → Applied), `relogin_persistence`, `cross_user_isolation` (`404`), `session_expired_notice` (`?reason=expired&next=%2Foverview`).
- **Keyboard Focus Check:** `Tab` navigation verified reaching interactive focusable element (`focusedTag: "A"`).
- **4-Viewport Responsive Matrix (`overflow: false` verified on `/overview`, `/jobs`, `/resume`, `/applications`, `/settings`):**
  - `1366×900` (Desktop): **PASS (`0` horizontal overflow across 5/5 routes)**
  - `1920×1080` (Large Desktop): **PASS (`0` horizontal overflow across 5/5 routes)**
  - `768×1024` (Tablet): **PASS (`0` horizontal overflow across 5/5 routes)**
  - `390×844` (Mobile): **PASS (`0` horizontal overflow across 5/5 routes)**

---

## 3. Documented Frontend Limitations
- **ESLint Not Installed:** `"lint": "tsc --noEmit"` runs TypeScript checking only (`eslint`, `eslint-config-next`, and `jsx-a11y` are not installed).
- **UI Gaps vs Backend Capabilities:** Backend endpoints for `/forgot-password`, `/reset-password`, `/verify-email`, `/automation/scheduled-jobs`, `/notifications`, `/interviews`, and `/users/me/preferences` (`PUT` missing) do not yet have dedicated frontend pages; `sessionStorage` JWT clears when opening a new browser tab.
- **CSP `'unsafe-inline'`:** Next.js script/style inline compatibility currently uses `'unsafe-inline'` in `next.config.js`.
- **Live Hosted E2E:** Vercel preview `dpl_Ekvp6qW3n9Trox5g3veNU1dQXtiQ` (`c10e9f4`) renders HTTP `200`, while live preview-to-Render workflows remain **BLOCKED** until Render staging recovers.
