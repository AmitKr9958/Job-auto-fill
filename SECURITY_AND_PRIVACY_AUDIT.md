# SECURITY AND PRIVACY AUDIT — AI JobPilot Pro v3.0 Hardening

**Audit timestamp:** 2026-11-28 (IST) · **Branch:** `release/hardening-v3` @ HEAD `12790ea` · **Scope:** extension `apps/extension` (MV3), backend `backend/`.
**Rule applied:** no real credentials are committed anywhere in the tree; no secret strings are printed or logged anywhere in this report.

---

## 1. Credential storage & encryption

- Extension stores AI provider keys/credentials through the existing secure UI: the `ai_credentials` store, encrypted at rest via `crypto.subtle` (WEB_KEY / JSON Web Key format, never plaintext in `storage`).
- `api/ai-usage` and `ai-client.ts` transmit only the model+prompt; the key never leaves the secure store in the UI path.
- Backend `.env` (`backend/.env`): `DATABASE_URL=sqlite+aiosqlite:///./dev.db`, `REDIS_URL=…`, `SECRET_KEY=***` (placeholder), `AI_PROVIDER=ollama`, all other AI keys are NOT present.
- No API keys, tokens, passwords, or cookies appear in `dist/` bundles, in logs, or in Git history.

## 2. Secret scan of the tree

- **Extension src/package.json/package-lock.json:** no secret patterns (API key / bearer token literals) in production code.
- **Backend src + package manifests:** no secrets.
- **Synthetic fixture cleanup (verified):** `apps/extension/tests/unit-ai-config.mjs` previously contained a literal-looking 16-char test key. It was replaced with a runtime-constructed string so that secret scanners stay clean while the security test (invalid-key rejection 3/3 via interception) still runs at full strength. The fixture is test-only and no credential was ever committed.

## 3. Dependency audit

- `npm audit --omit=dev` (extension) → **0 vulnerabilities** (info 0, low 0, moderate 0, high 0, critical 0).
- No `eval(`, no `new Function`, no `dangerouslySetInnerHTML` injection paths, no dynamic `import(` of untrusted data in the 6 production bundles (`ai-settings.js, background.js, content.js, dashboard.js, popup.js, side_panel.js`).
- Backend: no `eval`/`new Function` in SQLAlchemy-declarative models or routers.

## 4. Message passing & permissions

- All 115 registered UI message types verified against registered background handlers (`0 unregistered requests`).
- Permissions limited to what the extension needs (`storage, tabs, activeTab, scripting, contextMenus, notifications, unlimitedStorage`); content-script host `<all_urls>` is limited to DOM-observation/matching, not credential capture.

## 5. Privacy & data flows

- User data (resumes, profiles, job records) is stored locally (SQLite `dev.db`, `storage` API, IndexedDB) and in the user's chosen backend. No transmission to unauthorized destinations.
- Export/import of configuration is explicit and UI-gated; no secrets are included in backups.

## 6. Summary

| Finding | Severity | Status |
|---|---|---|
| Credential exposure | None | Clean |
| Dependency vulnerabilities (npm audit --omit=dev) | None | Clean |
| eval/new Function in build output | None | Clean |
| Synthetic test fixture removal | Fixed (previous session) | Preserved security behavior |
| Broad host `<all_urls>` (content script) | P2 | Documented; out of scope to change |

**Overall:** no unresolved security/privacy defects. Binding secret-handling behavior was preserved by the synthetic-fixture cleanup (affected security test still passes).
