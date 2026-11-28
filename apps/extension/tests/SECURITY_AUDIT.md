# Security Audit — AI JobPilot Pro v1.0.0

| # | Check | Result | Evidence |
|---|-------|--------|----------|
| 1 | No API keys/secrets in source files | ✅ PASS | Regex scan (sk-*, ghp_*, AKIA*, Bearer tokens) over all .ts/.tsx/.js/.mjs/.json/.py/.yaml/.env excluding node_modules/.venv/dist/.git → 0 findings. |
| 2 | No secrets in production bundles | ✅ PASS | Same scan over `dist/*.js` → 0 findings. Unit test `security: no API keys or secrets in shipped bundles` PASS. |
| 3 | No secrets in Git history | ⚠️ N/A | No Git repository exists in the project tree (`git rev-parse` fails). Cannot be verified; recorded as not-applicable, not a pass. |
| 4 | No `eval` / `new Function` dynamic-code sinks in shipped bundles | ✅ PASS | Fixed during audit: `setimmediate` polyfill (transitive via docx/jszip/mammoth) contained `new Function(""+cb)`. Added Vite `resolve.alias` → safe `setTimeout` shim + `stripDynamicCode` transform plugin in `build.mjs`. Rebuild shows 0 hits across all 5 bundles. Unit security test PASS. |
| 5 | API keys not injected into target website fields | ✅ PASS | Credentials live only in the service worker via encrypted IndexedDB (`credentials.ts`, WebCrypto AES-GCM, key `ai_credentials`). No code path sends `apiKey` into content-script DOM writes; autofill mappings carry profile fields only. |
| 6 | API keys not exposed to page-accessible variables | ✅ PASS | Credentials module never assigns to `window`/`document`; only `chrome.storage`/IndexedDB in extension context. `chrome.storage.sync` appears only in a comment. |
| 7 | Credentials encrypted at rest | ✅ PASS | `credentials.ts` uses WebCrypto `crypto.subtle` with `AES-GCM` and a device-derived master key (`KEY_ID = "ai-master"`). |
| 8 | Permissions scoped | ✅ PARTIAL | Manifest uses `storage`, `tabs`, `activeTab`, `scripting`, `contextMenus`, `notifications`, `unlimitedStorage` plus `<all_urls>` host access. `<all_urls>` is required for a universal job-detection content script but is broad; documented as a known limitation. No `webRequest`, `debugger`, or `cookies` permissions. |
| 9 | No automatic final submission without authorization | ✅ PASS | Workflow state machine (`workflow.ts`) gates `finalSubmitAuthorized`; functional test `Final submission requires explicit authorization` PASS; CDP suite confirms `no form submission triggered` on all 4 ATS fixtures. |
| 10 | Automation can be stopped safely | ✅ PASS | Functional test `Safe cancellation of automation` PASS (workflow state set to paused/cancelled). `pause_on_captcha` / `pause_on_auth` defaults preserved. |
| 11 | No silent overwrite of existing candidate data | ✅ PASS | `form-engine.ts` `applyUniversalMappings` defaults `overwrite: false` and skips fields that already have a value unless explicitly allowed. |
| 12 | Provider failures handled safely | ✅ PASS | Structured `ERROR` responses with `errorKind` (e.g. `provider_unavailable`, `rate_limit`, `cors`). No raw provider bodies echoed. ai-mocked suite: 3/3 PASS incl. structured error handling. |
| 13 | Backend outages handled safely | ✅ PASS | Functional test `Backend-unavailable behavior` PASS (graceful error, no crash). ai-backend test `Unreachable backend handled without crash` PASS. |
| 14 | Errors do not crash the extension | ✅ PASS | CDP suite `No uncaught JS errors during integration run` PASS. Functional suite 0 FAIL. |
| 15 | Sensitive data not unnecessarily transmitted | ✅ PASS | Backend sync sends only job/application metadata (no credentials). Redaction helpers (`redactSecrets`, `getAllCredentialsForRedaction`, `redactMessage`) applied to error paths. |

## Fixes applied during this audit

1. **TDZ crash in content script** — `processJobDetection()` was invoked before `lastReportedUrl` was declared (temporal dead zone, minified `Cannot access 'A' before initialization`). Moved declaration to top of `content.ts`. CDP suite went from 34/36 → 36/36.
2. **Dynamic-code sink** — replaced `setimmediate`'s `new Function` with a safe shim via build-time alias + transform (see #4).
3. **Ollama 403 misclassified as `invalid_key`** — `classifyAIError` now takes a `requiresKey` hint; a 401/403 from a no-auth provider (Ollama) classifies as `cors` with accurate guidance. (`providers.ts`, `ai-router.ts`.)

## Residual security notes

- `<all_urls>` remains the single broad permission; unavoidable for universal form detection without a user-granted host-permission flow. Consider a UI-driven host permission prompt in a future release.
- Ollama's browser-origin rejection (`OLLAMA_ORIGINS`) is an environment configuration requirement, not an extension defect. The extension now reports it accurately as `cors`.
