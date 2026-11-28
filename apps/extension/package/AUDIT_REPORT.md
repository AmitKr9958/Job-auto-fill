# AI JobPilot Pro — Production Readiness Audit

> **UPDATED AUDIT (2026-11-27):** A fuller, current audit with Phase 9/10 results,
> exact test counts, ZIP hash and the ATS/security matrices is at
> `apps/extension/AUDIT_REPORT.md` (repo-relative). Supporting evidence:
> `apps/extension/tests/ATS_COMPATIBILITY.md` and
> `apps/extension/tests/SECURITY_AUDIT.md`. The sections below are the prior
> audit and are retained for history.

Date: 2026-11-27 · Package version 1.0.0

## 1. Build status

- `npm run build` (`tsc && node build.mjs`) — **PASS**, TypeScript 0 errors.
- Output: 4 self-contained bundles (`background.js`, `content.js`, `popup.js`, `side_panel.js`), no ES `import` statements in any bundle (required for classic content scripts), no source maps.
- `dist/` contains only: manifest, 4 JS bundles, 2 HTML pages, 4 icons. Dev stubs `background.html` / `content.html` removed at build time.
- All dependencies resolve; Vite 5.4.21 + TypeScript 5.4.5.

## 2. Manifest validation

- `manifest_version: 3`, name `AI JobPilot Pro`, version `1.0.0`.
- `action.default_popup → popup.html` — exists.
- `side_panel.default_path → side_panel.html` — exists.
- `background.service_worker → background.js`, `"type": "module"` — exists.
- `content_scripts[0].js → content.js` — exists; no dangling `css` reference.
- Permissions: storage, tabs, activeTab, scripting, contextMenus, notifications, unlimitedStorage.
- Host permissions: `<all_urls>` (needed for job discovery on arbitrary career pages — see Security).
- Icons: 16/32/48/128 PNGs — all exist; valid PNG binaries.
- No development-only file references.

## 3. Installation test results

- **Google Chrome 158**: refuses `--load-extension` ("not allowed in Google Chrome, ignoring") — command-line unpacked loading is blocked by this Chrome build. Not a package defect; use `chrome://extensions` → Developer mode → Load unpacked (instructions in §9).
- **Microsoft Edge 158 (Chromium)**: loaded the unpacked `dist/` successfully — console confirmed `[JobPilot Pro] Background service worker loaded`, `Extension installed`, `Default profile loaded`. Service worker ID `feglofhbklohjbijgknnjplmefndeapk`.
- **Exact packaged folder** `package/ai-jobpilot-pro-1.0.0/` loaded independently on a second browser profile — same success lines, no manifest/load errors.

## 4. Functional test results

Real CDP-driven tests against the running extension (`tests/integration.mjs`): **36/36 PASS**.

- Popup and side panel both render React (previously blank — no `createRoot` call; fixed).
- Background message routing (`JOBPILOT_GET_ALL_JOBS`) returns `JOBS_FETCHED`.
- Job detection, title/URL/salary extraction through the real content script on 4 fixtures.
- Form field detection: 12 / 9 / 11 / 11 fields found.
- Assisted autofill: 7 / 4 / 10 / 8 fields filled; values verified in the live DOM.
- Dynamically loaded fields detected (Greenhouse timer, Workday button).
- No form submissions triggered in any test.
- No uncaught JS errors.

AI / backend (`tests/ai-mocked.mjs`, `tests/ai-backend.mjs`):

- AI answer path **3/3 PASS** with CDP-intercepted OpenAI-compatible response: correct model (`gemma4:12b`), prompt, answer string, and structured 500 error handling.
- Backend sync **4/5 PASS**: mock backend synced 2 jobs, jobs readable from storage, unreachable backend and unknown message types handled structurally.
- The one failure is environmental, not a code defect: the real local Ollama returns **HTTP 403** to browser requests because of its CORS origin policy (`OLLAMA_ORIGINS` does not include `chrome-extension://…`). The extension reports `AI API error: 403` correctly.

Offline unit tests (`tests/unit.mjs`): **9/9 PASS** — semantic field inference, profile mapping, job filter/sort, detection heuristics, manifest refs, no dev files, no secrets, no `eval`/`new Function`.

## 5. ATS compatibility test results

Synthetic local forms (`tests/fixtures/`), served over `http://127.0.0.1:8765`. No real employers contacted.

| Fixture | Fields | Filled | Text | Select | Radio | Checkbox | Textarea | File | Multi-step | Dynamic |
|---|---|---|---|---|---|---|---|---|---|---|
| Greenhouse | 12 | 7 | ✓ | ✓ | ✓ | ✓ | ✓ | skipped | ✓ | ✓ |
| Lever | 9 | 4 | ✓ | ✓ | n/a | ✓ | ✓ | skipped | n/a | n/a |
| Workday-style | 11 | 10 | ✓ | ✓ | ✓ | ✓ | ✓ | skipped | ✓ | ✓ |
| Generic | 11 | 8 | ✓ | ✓ | ✓ | ✓ | ✓ | skipped | n/a | n/a |

File inputs are deliberately skipped — browsers do not allow programmatic file assignment; user selection is required.

## 6. Security findings

- No API keys, bearer tokens, or secrets in source or bundles (scanned both).
- No `eval` / `new Function` / remote script injection in bundles.
- Personal data (name/email/phone) was hard-coded in the shipped bundle — **removed**; profile now starts empty and must be filled at runtime.
- No automatic submission path exists; `applyFieldMappings` only sets values and dispatches `input`/`change`; `autoApply` defaults to `false`.
- All network endpoints are localhost (AI `127.0.0.1:11434`, backend `localhost:8000`) over plain HTTP — acceptable locally, not suitable for a remote deployment without TLS.
- Context menu's dead external URL (`https://jobpilot-pro.app/dashboard`) replaced with the bundled side panel.
- Residual risks: `host_permissions: <all_urls>` is broad (required for generic career-page discovery); `JOBPILOT_SYNC_WITH_BACKEND` accepts a caller-supplied URL (only reachable from the extension's own contexts). Console logs contain message types and errors, not PII.

## 7. Remaining bugs / limitations

1. Real Ollama AI answers fail with 403 until `OLLAMA_ORIGINS` allows the extension origin (environment configuration).
2. Local backend on port 8000 is not running; startup sync logs a handled warning.
3. `company` extraction is empty on fixtures that lack `og:site_name`/author/`.company`; falls back to empty string.
4. Chrome 158 cannot be loaded unpacked via CLI flag — use `chrome://extensions` (see §9).
5. Resume file upload and cover-letter PDF parsing are not implemented; file inputs require manual selection.

## 8. Package

- ZIP: `C:/Users/amitk/jobpilot-pro/apps/extension/package/ai-jobpilot-pro-1.0.0.zip`
- Unpacked folder: `C:/Users/amitk/jobpilot-pro/apps/extension/package/ai-jobpilot-pro-1.0.0/`
- SHA-256: `8886a32537bc8be2f93ee0e6a2377fc087546104d980a2dc34daea8d5fd07672`
- 11 entries: manifest.json, 4 JS bundles, popup.html, side_panel.html, 4 PNG icons. No maps, `.env`, sources, or node_modules.

## 9. Loading in Chrome

1. Open `chrome://extensions`.
2. Enable **Developer mode** (top-right).
3. Click **Load unpacked**.
4. Select `C:\Users\amitk\jobpilot-pro\apps\extension\package\ai-jobpilot-pro-1.0.0` (or `apps\extension\dist`).
5. Confirm the card shows **AI JobPilot Pro 1.0.0** with no errors; pin it from the extensions menu.
6. For AI answers, allow the extension origin in Ollama (`OLLAMA_ORIGINS`) or configure a CORS-enabled proxy.
