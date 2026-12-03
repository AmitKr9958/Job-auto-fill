# CHROME AUTOFILL ACCEPTANCE REPORT

Project: JobPilot Pro (AmitKr9958/Job-auto-fill)
Phase: 8 — Chrome Extension Live Local Testing
Date: 2026-12-03

## Objective
Verify the Chrome extension: installation, manifest, service worker, popup,
dashboard, AI settings, backend URL persistence, profile management, resume
upload, job matching, job saving, application tracking, content-script
injection, message communication, and autofill on a controlled test page.

## Implementation
- `extension/` directory — Chrome Extension (Manifest V3). Package is built by
  the frontend (`next build`) and bundled for the extension.

## Verification status
NOT VERIFIED — no live Chrome automation was performed in this environment, and
the extension is a client-side browser artifact that cannot be tested here
without a real Chrome test profile + local backend. The extension build and
type-check are the only automated evidence available.

## What can be verified here (non-nested)
- The backend's `AI_PROVIDER_ACCEPTANCE_REPORT.md` documents the AI surface the
  extension calls.
- The backend's `RESUME_ACCEPTANCE_REPORT.md` and `JOB_MATCHING_ACCEPTANCE_REPORT.md`
  document the matching/saving/subscriptions surfaces.

## Exact manual test instructions (for a real Chrome install)
1. Build the extension bundle and load it unpacked in Google Chrome
   (`chrome://extensions` → `Load unpacked`).
2. Open the extension popup and confirm the manifest/service-worker/static
   assets load.
3. Open the dashboard and configure the backend URL (default:
   `http://localhost:8000`).
4. Log in / connect the backend to the extension; confirm the backend URL
   persists across reloads.
5. Upload a resume and verify it is stored and associated with the logged-in
   user (cross-account isolation: user B must not see user A's resume).
6. Open a job detail, run job matching, and confirm the candidate profile is
   built from the backend and the match score is returned.
7. Save a job and confirm the application/tracking state is persisted.
8. Authorise the content script and test autofill on a **controlled test page**
   (never a real job-application page).
9. Verify every button/control has real behaviour; report any non-functional
   controls.

## Verdict
BLOCKED — live Chrome testing and a controlled test page are required to
produce the `CHROME_AUTOFILL_ACCEPTANCE_REPORT.md` for this phase. Provide
exact manual instructions above; execute them in a real Chrome profile + local
backend to complete this phase.

## Artifacts
- `extension/` — Chrome Extension (MV3) source.
