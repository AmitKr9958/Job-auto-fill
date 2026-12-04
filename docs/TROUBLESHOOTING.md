# Troubleshooting

## “Backend URL is not configured”

`NEXT_PUBLIC_API_URL` was missing at **build** time. Set it in the frontend host
and rebuild. Local `localhost`/`127.0.0.1` pages fall back to
`http://127.0.0.1:8000`; hosted pages do not.

## CORS error

The exact browser origin (scheme + host + port) must be in
`BACKEND_CORS_ORIGINS`. Use a JSON array in the environment:

```text
BACKEND_CORS_ORIGINS=["https://your-frontend.example"]
```

Wildcards are refused in production. Changing the environment requires a
backend restart/redeploy.

## 401 / immediate sign-out

- Access tokens expire after 30 minutes.
- Refresh is intentionally 501; sign in again.
- A 401 also clears the session and redirects to `/login`.
- Check the system clock; a large clock skew invalidates `nbf`/`exp`.

## Registration works, login fails

This deployment marks accounts verified because it has no email delivery
service. If a row was created with `is_email_verified=false`, update it through
an admin SQL session or recreate the test account. Do not disable verification
checks in code.

## “Profile not found” after signup

Registration creates a profile only when a full name was supplied. Open Resume
Studio and save a profile, or upload a resume whose parser extracts a name.

## Resume upload rejected

- Allowed: PDF, DOCX, TXT.
- Max 10 MB.
- PDF must start with `%PDF`; DOCX must contain `word/document.xml`; TXT must be
  UTF-8 and not contain NUL bytes.
- A scanned/image-only PDF can parse to empty text. Use OCR outside the app or
  a text-based PDF.

## Jobs discovery returns no records

- Arbeitnow is Europe-heavy; Remotive only lists remote roles.
- Adzuna needs `ADZUNA_APP_ID` and `ADZUNA_APP_KEY`.
- Read the `unavailable` array; provider outages are reported there.
- No synthetic jobs are substituted.

## Salary says “Not provided”

That is intentional. The source omitted it; the UI does not invent an estimate.

## Match endpoint errors

- The user must have a profile for a meaningful score.
- A job can be matched by many users; uniqueness is `(user_id, job_id)`.
- If a legacy database still has a unique `job_match_scores.job_id` index, run
  migrations through `c8e1f3a2d7b9`.

## Applications cannot be created for a job

- Duplicate `(user, job)` returns 409.
- A legacy unique `applications.job_id` index must be replaced by
  `d9a3c4e5f601`.

## AI is unreachable

- `ollama serve` is not running, or `AI_BASE_URL` is wrong.
- Render cannot reach your home `127.0.0.1`; use a hosted provider or a secured
  tunnel.
- A cold model can take minutes. Keep the local timeout at 300s and warm it.
- Empty output usually means a thinking model consumed its token budget; set
  `AI_THINKING=false` and prefer `qwen2.5:3b`.

## AI test returns 503

This is an honest failure. Check `/api/v1/ai/status`; do not report AI as
working based on a mocked test.

## Extension does not load

- Use Google Chrome, not Edge.
- Build first: `cd apps/extension && npm run build`.
- Load `apps/extension/dist` as unpacked.
- Chrome for Testing is recommended for automated runs; branded Chrome ignores
  some extension flags.
- Reload the extension after a rebuild.

## Extension fields not detected

- The fixture/vendor page may render fields in a closed shadow root or
  cross-origin iframe; those are not claimed as supported by the current suite.
- Refresh the page after installing/updating the extension.
- Check the service worker console for errors.

## Database errors after upgrade

Run `alembic current` and `alembic upgrade head`. If a fresh migration-only
database is missing timestamps, revision `b7e4d2c901af` repairs it. Back up
before applying to any shared database.

## Staging version is not the pushed commit

Render is not tracking the branch or auto-deploy is off. Check the service
settings in the Render dashboard; do not create a second production service.
