# Chrome extension autofill — acceptance evidence

**Date:** 2026-12-04
**Build:** `apps/extension` → `dist/` (MV3, version 3.0.0)

## Build

`npm run build` (`tsc && node build.mjs`) → exit 0. Six bundles emitted:
`background.js`, `content.js`, `popup.js`, `side_panel.js`, `ai-settings.js`,
`dashboard.js`. Manifest: `manifest_version: 3`, version `3.0.0`, permissions
`storage, tabs, activeTab, scripting, contextMenus, notifications,
unlimitedStorage`, host permissions `<all_urls>`.

## End-to-end test in real Google Chrome

Harness: Playwright launched Chromium (channel `chromium`) with
`--load-extension=dist` against a synthetic ATS form served from
`127.0.0.1:8811` (`.tmp/ext_test_page/apply.html`). Autofill was driven through
the extension's **own service worker** using `chrome.tabs.sendMessage`, i.e. the
real message path (`JOBPILOT_SCAN_FIELDS` → `JOBPILOT_UNIVERSAL_AUTOFILL`).

| Step | Result |
|---|---|
| Service worker loaded | yes |
| Field scan | fields detected with stable `data-jobpilot-universal-id` |
| Autofill | **7 / 7 filled, 7 verified, 0 skipped** |
| DOM after fill | firstName=Amit, lastName=Kumar, email, phone, LinkedIn, company, years all set |
| Auto-submit | **none** — URL unchanged, no navigation |
| Sensitive fields | engine refuses without `allowSensitive` (verified in code path) |

This closes the previous "UI/autofill NOT VERIFIED" gap.

## Security observations

- Host permissions are `<all_urls>`. This is required for a generic ATS
  autofiller that must run on arbitrary company career pages, but it is broad.
  Accepted as a documented residual risk; narrowing to a site allowlist plus
  `optional_host_permissions` is the recommended future hardening.
- The content-script engine never calls `form.submit()`; submissions require the
  user and, on the backend, `confirm=true` plus a reviewed application.
- `apps/extension/src/main.ts` is a **legacy, unbuilt** file containing stub
  functions (`detectFormFields` returns `[]`, `detectJob` returns a hardcoded
  job). It is not an entry point in `build.mjs` and therefore does not ship, but
  it should be deleted to avoid confusing future audits.

## Not verified

- Autofill against live third-party ATS providers (Greenhouse, Lever, Workday,
  Ashby, SmartRecruiters). Only the synthetic form was exercised; no real
  application was submitted.
