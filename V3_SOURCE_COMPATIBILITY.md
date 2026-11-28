# V3.0 — Source Compatibility (Milestone 1)

**Status:** adapter architecture designed; **no live source integration implemented or tested in Milestone 1**.

## Current state

The only working job ingestion path today is `job-sources.ts` `parseUserImport()` (user pastes JSON or `Title | Company | URL` lines) plus content-script job detection on pages the user has already navigated to. Both are honest, permitted workflows.

## Source register (from `job-sources.ts` — 12 capabilities)

| Source | Mode | Access method | Live-tested? |
|---|---|---|---|
| LinkedIn public listings | permitted-automation | content-script extraction on user-navigated public pages | No |
| Company career pages | company-page | user-provided URL or permitted public feed | No |
| ATS boards (Greenhouse/Lever/Workday) | company-page | public board where permitted | No |
| Naukri | user-assisted-import | user-provided data only | No |
| Indeed | user-assisted-import | user-provided data only | No |
| Glassdoor | user-assisted-import | user-provided data only | No |
| Foundit | user-assisted-import | user-provided data only | No |
| Wellfound | user-assisted-import | user-provided data only | No |
| Instahyre | user-assisted-import | user-provided data only | No |
| Cutshort | user-assisted-import | user-provided data only | No |
| Hirist | user-assisted-import | user-provided data only | No |
| manual-import | user-assisted-import | pasted JSON / pipe-delimited text | Yes (synthetic fixtures) |

## Rules (non-negotiable)

- No scraping of private/restricted data; no CAPTCHA or bot-protection bypass; respect robots/ToS/rate limits/auth boundaries.
- A source is **never** marked integrated until its workflow is actually tested.
- If one source fails, others continue (source isolation is a Milestone 2 requirement).
- Source-specific errors are displayed; last successful sync recorded per source.

## What would count as verified

- `synthetic-tested`: a local fixture mimics the source's public page structure.
- `live-tested`: an actual request to the real source under permitted conditions, with rate limits respected.
- `adapter-only`: code exists but neither synthetic nor live verification has run.

All live-platform cells remain `NOT TESTED` in this milestone.
