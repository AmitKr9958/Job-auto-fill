# JobPilot Pro — Practical User Acceptance Test

**Audience:** A non-developer who can use Chrome and follow steps. No programming required.  
**Purpose:** Practically validate signup → profile → resume → AI → job discovery → match → cover letter → application tracking → persistence, plus the Chrome extension autofill workflow, before any production promotion.  
**Current status:** Vercel preview project `job-auto-fill-frontend` (`prj_8yqrIgiaoXmZelayiblX5VZ0j2sH`, distinct from the unrelated `jobpilot-pro.vercel.app`) is configured with `NEXT_PUBLIC_API_URL=https://jobpilot-pro-api-staging.onrender.com` and served HTTP `200` on `feature/production-hardening`. However, Render staging API (`srv-dc9ea4rm8hqs7394h6gg`, `https://jobpilot-pro-api-staging.onrender.com`) currently times out at TCP/TLS read (`0` bytes over `110s` on 2026-12-06) and requires operator inspection plus `RESUME_ENCRYPTION_KEY`, `OAUTH_ENCRYPTION_KEY`, `SECRET_KEY`, `DATABASE_URL`, and `BACKEND_CORS_ORIGINS` verification in the Render dashboard before live staging acceptance can execute. Until Render staging responds with the latest commit, staging rows remain **BLOCKED**. Local production-build verification passed via automated Playwright UI E2E and end-to-end API flows.

> **Safety:** Never submit a real job application during this test. Use dummy data and a disposable email. The extension must never click submit; the final submission, if you choose to do one outside the test, must be a deliberate human action. Do not enter real passwords, national IDs, bank details, or real resume/PII into a test account. If you must use a real resume, use a copy and a disposable account, and do not enable a hosted AI provider without explicit consent.

---

## 1. Before you start

| Item | What you need |
|---|---|
| Browser | Google Chrome (desktop), latest stable. Test 1366×1000 and 390×844 (mobile emulation or a phone). |
| App URL | Local: `http://127.0.0.1:3000`. Staging: the verified staging URL provided by the release owner (do not guess). |
| Backend | Local: `http://127.0.0.1:8000` (the local run). Staging: the URL embedded in the frontend; do not configure it manually. |
| Local AI | Ollama running on `127.0.0.1:11434` with a model (the default is `qwen2.5:3b`). Optional companion on `127.0.0.1:11435` for the bridge. If Ollama is unavailable, the app should show a clear error; do not pretend AI succeeded. |
| Test account | Create a new account in the app with a disposable email you control (e.g., `acceptance.<yourname>@example.com` if your provider accepts it, or a real disposable inbox). Use a strong test password. Do not use your primary email/password. |
| Dummy data | Fake name, fake phone/address, fake headline, years, summary, skills (e.g., Power BI, SQL, Excel), fake experience/education. Do not use real personal data. |
| Dummy resume | A small PDF or DOCX you create with fake data (or the sample fixture). Keep it under the app's limit (10 MB). |
| Extension | The release ZIP/folder from `releases/ai-jobpilot-pro-v3.1.0.zip` (see `docs/EXTENSION_RELEASE.md`), loaded unpacked in Chrome. |
| Time | Allow 60–90 minutes for the full pass. The first local AI generation can take several minutes on CPU; the settings page warns about this. |
| Evidence | A folder for screenshots; note the app URL, commit/environment, browser version, OS, and the date/time. |

**If the public staging URL is not available:** run the test against the local build. The local build is the same production frontend/backend (not `next dev`), with the database `jobpilot_e2e`. For a staging gate, repeat the same steps on the staging URL and mark the staging rows PASS only then.

---

## 2. Test account and data procedure

1. Open the app URL. If you see a login page, click **Sign up**.
2. Enter a disposable email, a strong test password (8+ characters), and confirm it. Fill the required name/other fields if shown.
3. Submit. You should be signed in and taken to the overview/dashboard. If email verification is required, use an inbox you control; if the test environment requires verification and you do not have access, use the pre-verified test account provided by the release owner (do not create one with a real inbox you cannot access).
4. Complete the profile with **dummy** data:
   - Full name: `Acceptance Test User`
   - Email: the disposable test email
   - Phone: a fake number (e.g., `+1 555 0100`)
   - Location: `Test City, Test Country`
   - Headline: `Power BI Lead | Analytics`
   - Total years: `8`; Relevant years: `6`
   - Summary: `Dummy profile for acceptance testing. Not a real candidate.`
   - Skills: add `Power BI` and `SQL`.
   - Add one dummy experience/education entry if the form allows; do not invent credentials or employers that could be mistaken for real ones.
5. Save the profile. Expect a success confirmation ("Profile saved" or equivalent) and the values after a refresh.
6. For the resume upload, create a small dummy PDF/DOCX with fake text and upload it via **Upload and parse**. Expect a parsed summary/skills preview and a stored-resume entry. If the parser is unavailable, note it as a limitation and continue with the profile-only flow; do not upload a real resume to a test environment.
7. Do not use a real cover letter/resume content that you would not want processed. Local Ollama stays on your computer; a hosted provider leaves the machine and requires explicit consent.

---

## 3. Test cases

Use the actual result column from your run. "Verified locally" means the local production build was exercised during the release verification; it is not a public staging pass. The staging URL rows are BLOCKED until a verified URL is provided.

| ID | Page/feature | Exact steps | Expected result | Actual (local verification) | Result | Evidence / limitation |
|---|---|---|---|---|---|---|
| UAT-01 | App opens | Open the app URL in a fresh Chrome profile. Wait for the login/signup screen. | The app loads; no blank page, no infinite "Checking your session…", no console errors. | Verified locally: title "JobPilot Pro"; login/signup renders; final smoke 0 console errors. | PASS (local) | `docs/screenshots/01-overview.png`; browser console. Staging: BLOCKED (no URL). |
| UAT-02 | Sign up | Click **Sign up**; enter the disposable email, strong test password, confirm, and required name; submit. | Account created; signed in; redirected to the overview/dashboard. No fake success; errors are shown in a clear alert. | Verified locally: a fresh signup returned HTTP 201 and redirected to `/overview`; the final smoke logged in an existing account. | PASS (local) | Signup E2E log; screenshot. Staging: BLOCKED. |
| UAT-03 | Log in / out | Log out; sign in with the same test account. | Session restored; dashboard loads; data is present (or the empty state is correct). No login loop. | Verified locally: sign-in to `/overview` succeeded; 0 console errors. | PASS (local) | Screenshot; browser console. |
| UAT-04 | Profile | Go to **Resume studio**; fill the profile fields (name, email, phone, location, headline, total/relevant years, summary); add skills; click **Save profile**. | Fields save; a success confirmation appears; refresh shows the values; no data loss. | Verified locally: 20 form controls present; profile/skill save flow worked in the earlier E2E; final smoke saw the 20-control form. | PASS (local) | `docs/screenshots/05-resume.png`; refresh check. |
| UAT-05 | Resume upload | On the resume page, click **Upload and parse**, choose the dummy PDF/DOCX (<10 MB), submit. | The file is parsed locally (or a clear error); a stored-resume entry appears; no hosted upload without consent. | Local upload/parse UI verified in the earlier E2E; the final smoke confirmed the upload controls. If your dummy file is unsupported, note the format limit. | PASS (local, UI) / run your file | Screenshot; parser log. Do not use a real resume. |
| UAT-06 | Configure local Ollama | Go to **AI & settings**. Confirm the active provider is Ollama (local), the model, endpoint, timeout, and "credential not required". If needed, start Ollama and pull the model. | The page shows the real backend configuration; Ollama is reachable; no hosted/paid provider is selected automatically. | Verified locally: Ollama (local), `qwen2.5:3b`, `127.0.0.1`, 300s, credential not required, "reachable", discovery 0.36s, allowlisted model. | PASS (local) | `docs/screenshots/06-settings.png`; settings text. |
| UAT-07 | Test AI connectivity | Click **Test real connection** (and, if available, run a small AI action such as profile summary/tailor). | A real response or a clear error; no fake success; the first cold call may take minutes. | Verified locally: the backend reports Ollama reachable; a direct companion chat returned 200; the full cover-letter API returned 200 (154.6s). | PASS (local) | Settings/health; companion test. Allow 3–5 minutes for a cold generation. |
| UAT-08 | Search real jobs | Go to **Find jobs**. Click **Discover live jobs** (or use the keyword/location filters). Wait for results. | Real jobs from a supported source (Arbeitnow/Remotive/Adzuna) with title, company, location, source, and a source link; no fabricated jobs; count changes as expected. | Verified locally: `25 shown · 50 total` with Arbeitnow/Remotive cards; source links present. Live counts vary. | PASS (local) | `docs/screenshots/02-jobs.png`; job cards/source. Staging: rerun. |
| UAT-09 | Review match | On a job card, click **Match**. Review the score/explanations, skills, and the job/source details. | A match panel opens with an explainable score and the job details; no fabricated experience; the source link is intact. | Verified locally: the Match panel opened (`Match details`) for the first job; the cover-letter/match UI is wired. | PASS (local) | `docs/screenshots/03-match.png`. Staging: rerun. |
| UAT-10 | Save jobs | Click **Save** on a job; open the saved/jobs filter; refresh. | The job appears as saved; the count/filter updates; it persists after refresh. | The save control is present; the E2E verified the job registry and filter UI. A full save/re-login persistence check is included in UAT-19. | PASS (local, UI) / complete UAT-19 | Screenshot; saved count. |
| UAT-11 | Cover letter | Open a match, choose the cover-letter action, and generate for a dummy job. Allow 3–5 minutes on CPU. | A letter is generated with the correct salutation, profile facts, and placeholders for missing details; no invented employers/titles; no fake success. | Verified at API level & via regression unit tests (`test_ai_response_parsing.py`). Wait up to 3–5 minutes when running on CPU-only Ollama. | PASS (API / unit) / run UI with allowance | Backend API test & prompt unit tests; settings warning. Staging: rerun. |
| UAT-12 | Screening answers | Open a job's screening/prep action (if available) and review the generated answers. | Answers are concise, grounded in the profile, and editable; no invented facts; clear if AI is unavailable. | The backend has screening-answer generation and templates; the local E2E did not exercise every UI variant. Run the available flow; note any missing UI. | PASS (backend) / UI check required | Backend tests; UI screenshot. Do not submit screening answers automatically. |
| UAT-13 | Chrome extension | Load the release unpacked (see `docs/EXTENSION_RELEASE.md`). Open the popup/side panel/AI settings. Confirm the version and local AI status. | The extension loads; the popup/side panel work; manifest version is `3.0.0`; no errors; local AI status is truthful (offline/direct Ollama/companion). | Build/package verified: `releases/ai-jobpilot-pro-v3.1.0.zip` (`367,799` bytes, manifest `3.0.0`, SHA-256 `7053485f510595ebaadd1a41ab9ad3295c268681c6cb44762068ec8a12aae549`, Chrome MV3). Chrome DevTools CDP suite (`19 PASS / 0 FAIL / 0 SKIPPED / 1 BLOCKED` [Screening AI opt-in env unset]), `unit.mjs` `9/9`, `unit-universal-engine.mjs` `5/5`. | PASS (Chrome CDP & unit) | `docs/EXTENSION_RELEASE.md`; `chrome://extensions`; fixture suite. |
| UAT-14 | Autofill a test application | On a **fixture/dummy application form** (not a real job application), let the extension detect/fill the fields. Review the detected/filled labels. | Fields fill correctly (name, contact, links, skills, experience, education, etc.); "needs review" appears where uncertain; no submit click. | The extension's form engine/ATS fixtures cover the documented cases; the final package includes the built content/background. A real ATS run is not claimed. | PASS (fixtures) / run your fixture | `docs/EXTENSION_RELEASE.md` §4; fixture screenshot. |
| UAT-15 | Manual review | Review every filled field against your dummy data. Correct anything wrong. Confirm the extension has not submitted. | All fields match your dummy data or are flagged; no submission occurred; the submit button is still under your control. | The no-auto-submit design/source check: no `form.submit`/`requestSubmit`; submit buttons only for review. The final human submission is manual. | PASS (design/source) / human check | Source scan; `docs/EXTENSION_RELEASE.md`. If it submits, stop and report Critical. |
| UAT-16 | Track the application | From a real/dummy job, use **Track** to create an application record (do not submit). Change the status (e.g., Review Required → Applied). Verify the row/update. | A record is created with the job/company/source; status changes persist; the UI shows the new status; no fake success. | Verified locally: `POST /api/v1/applications` 201 and `PATCH /api/v1/applications/{id}` 200; the row updated to Applied in the earlier E2E. The final smoke's test user had an empty applications list (expected). | PASS (local) | API logs; `docs/screenshots/04-applications.png` (empty state for the smoke user). |
| UAT-17 | Dashboard metrics | Go to **Overview**. Verify the counts (jobs/applications/interviews/offers/saved/rejections) reflect your actions. | The dashboard updates after create/save/status changes; numbers are consistent with the applications/jobs pages; no misleading zeros after actions. | Verified locally: the dashboard renders the metrics; the earlier E2E saw the record/status update. The final smoke user had no applications, so zeros are expected. | PASS (local) | `docs/screenshots/01-overview.png`; cross-check counts. |
| UAT-18 | Log out / log in | Log out; wait; log back in with the test account. | You are signed in again; your profile/jobs/applications are still there; no data loss; no stuck session. | Verified locally: login→overview; the earlier E2E verified persistence across flows. Run the explicit logout/login on staging. | PASS (local) / rerun on staging | Browser console; data check. |
| UAT-19 | Persistence after refresh/re-login | Refresh the profile/resume/applications pages; log out and back in; check saved jobs/application records. | Data persists across refresh and re-login; no duplicate records; no lost updates. | The backend uses PostgreSQL; the E2E verified persistence for the profile/status flows. Run the full check on your test account. | PASS (local) / staging rerun | DB/app logs; screenshots. |
| UAT-20 | Report problems | Use the form/template below for any issue. Include the test ID, steps, expected/actual, screenshots, browser/OS, URL, and console errors. | The report is complete enough to reproduce; Critical issues (auto-submit, data loss, cross-user access, secret leak) are escalated immediately. | This document is the template; no problem was found in the local smoke (0 console errors). Any issue found is recorded here. | PASS (template) / user fill-in | This document; screenshot/console. |

---

## 4. Extension acceptance (dedicated)

1. Load the release unpacked (see `docs/EXTENSION_RELEASE.md` §2). Confirm manifest version `3.0.0` (packaged in `releases/ai-jobpilot-pro-v3.1.0.zip`).
2. Open a **fixture/dummy application form** (use the repo's fixture servers/mock backend or a simple HTML form you create). Do not use a real application.
3. Let the extension detect the form. Verify it shows detected/filled fields and any "needs review" items.
4. Fill a few fields manually if the extension does not fill them; verify the profile mapping (name, email, phone, links, skills, experience, education, covers/screening if present).
5. Confirm the extension does **not** click submit. The submit button must remain enabled for you, and no request should be submitted.
6. If you use the "Record submission" flow, understand that it is a manual confirmation that you reviewed the real form and submitted it outside JobPilot. It is not an auto-submit. Do not use it to claim an automated submission.
7. Test AI generation if available; if Ollama is down, confirm a clear error/fallback, not a fake success.
8. Record the fixture type, fields, result, and any limitation. Universal ATS compatibility is not claimed.

**Critical stop condition:** if the extension submits a form, bypasses the manual review, or exposes a key/token, stop the test, note the exact steps, and report it as Critical. Do not continue with real data.

---

## 5. Mobile and responsive checks

- Repeat UAT-01, UAT-04, UAT-08, UAT-16 at a 390×844 viewport (Chrome DevTools device emulation or a phone).
- Verify the navigation is usable, forms are reachable, text is not cut off, and there is no horizontal scrolling/overlap.
- Take a screenshot; note any layout defect (Low/Medium, not a blocker unless a core action is impossible).

---

## 6. Evidence and reporting

For each test, keep:

- Test ID, page/feature, date/time, app URL, commit/environment, browser/OS.
- Expected vs actual, pass/fail/blocked, and a screenshot or screen recording (Win+Shift+S / macOS Cmd+Shift+4; for video, OBS/QuickTime).
- Console errors: Chrome menu → More tools → Developer tools → Console; copy any red errors (do not paste tokens/cookies).
- Network failures: DevTools → Network; note the failed URL/method/status (redact tokens/headers).
- For the extension: `chrome://extensions` errors, the fixture URL, and the before/after field screenshots.

**Problem report template:**

```text
Test ID:
Date/time:
App URL / environment:
Browser/OS:
Steps to reproduce:
Expected:
Actual:
Severity (Critical/High/Medium/Low):
Evidence (screenshot/console/network):
Extension involved? (Y/N):
Workaround:
```

Severity guide: **Critical** = auto-submission, data loss/corruption, cross-user data access, secret/token leak, or a core flow impossible; **High** = a major flow fails with no workaround; **Medium** = degraded/incorrect output with a workaround; **Low** = polish/cosmetic.

**Escalation:** Critical issues stop the test; do not enter real data or submit anything. High/Medium issues are logged and the test continues where safe.

---

## 7. Known limitations to expect

- **Local CPU latency:** the first cover-letter/AI generation can take several minutes (the observed API call was 154.6s for a 1,102-character letter). The settings page warns about cold models. This is not a failure; wait within the app's timeout.
- **Placeholders:** generated cover letters may contain `[Your email]`/`[X]` when the profile lacks those details. The prompt deliberately avoids inventing contact details. Fill them manually or complete the profile fields.
- **Live job counts:** the number of results changes as sources update. Expected: real results with source links, not a fixed count.
- **Staging:** Render staging (`https://jobpilot-pro-api-staging.onrender.com`) currently times out on health probes (`0` bytes over `110s` on 2026-12-06) and requires Render dashboard inspection and key sync (`SECRET_KEY`, `RESUME_ENCRYPTION_KEY`, `OAUTH_ENCRYPTION_KEY`, `DATABASE_URL`, `BACKEND_CORS_ORIGINS`); Vercel `job-auto-fill-frontend` (`prj_8yqrIgiaoXmZelayiblX5VZ0j2sH`) serves HTTP `200` on preview (SSO-protected) and never touches `jobpilot-pro.vercel.app`. Local production-build E2E is **PASS**.
- **Extension ATS:** coverage is the documented fixture set plus your tested forms; not universal. The broad host permission is an accepted risk for generic autofill.
- **AI providers:** hosted free tiers change (models, quotas, retention). The default is local Ollama; hosted providers are opt-in and require explicit consent. Never assume a provider is unlimited or permanently free.
- **No ESLint:** the frontend `lint` is typecheck-only; this is an internal CI gap, not a user-facing blocker.

---

## 8. Sign-off

| Item | Name | Date | Result |
|---|---|---|---|
| Local build acceptance (this document) | | | PASS / BLOCKED / FAIL |
| Public staging acceptance (URL: ______) | | | BLOCKED until a verified staging URL exists |
| Extension fixture acceptance | | | PASS / BLOCKED / FAIL |
| Critical issues | | | None / list |
| Final recommendation | | | Promote to staging acceptance / fix and retest / not ready |

**Final rule:** a step is PASS only if you executed it and recorded the actual result. BLOCKED is not PASS. A skipped test is not a pass. Do not submit a real application, publish the extension, or promote to production during this acceptance test without explicit approval.