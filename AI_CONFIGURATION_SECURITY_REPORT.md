# AI Configuration Security Report

**Date:** 2026-11-28 · **Scope:** AI provider/model/API-key configuration in `apps/extension`.

## Credential storage design (verified in source)

- `credentials.ts` encrypts keys with **AES-GCM 256** using a **non-extractable** `CryptoKey` generated in WebCrypto.
- The key is stored in **IndexedDB** (object store `ai_credentials`); only **ciphertext** + a random 12-byte IV (`crypto.getRandomValues`) are written to `chrome.storage.local` key `ai_credentials`.
- Credentials are never written to `chrome.storage.sync`, content scripts, or page-accessible variables.
- `maskSecret()` is used for display; saved keys are never shown in full again.
- `redactSecrets()` / `redactMessage()` are applied to background error paths before logging/returning.

**Honest limitation:** the encryption key and ciphertext live in the same browser profile. This protects against casual inspection/storage export but is **not** hardware-backed and **not** a server-side vault — code executing in the extension origin can request decryption. There is no backend credential vault in this project; one was not invented. No keys are silently transmitted to any external service.

## Checks performed

| Check | Result | Evidence |
|---|---|---|
| No API keys in source (excluding node_modules/.venv/dist/.git) | PASS | regex scan for `sk-`, `ghp_`, `AKIA`, Bearer literals → 0 findings |
| No secrets in production bundles | PASS | all 6 `.js` bundles scanned → 0 matches |
| No keys in Git history | PASS | repo scan → 0 matches (values never printed) |
| No `eval` / `new Function` in bundles | PASS | 0 in all bundles |
| Masked key display | PASS | live test: saved key returns `••••••••`, full key absent from `AI_GET_STATE` |
| Full key absent from AI state to UI | PASS | live assertion on `JSON.stringify(state)` |
| Key absent from config export | PASS | **bug fixed**: recursive secret-field scrubbing added; live assertion passed |
| Key absent from errors | PASS | connection-test error output has no key; redaction helpers used |
| Custom headers cannot carry secrets | PASS | validation rejects Authorization/API-key/token/cookie headers and key-shaped values |
| Empty key rejected | PASS | UI validation + `validateCustomProvider` / `AI_SET_CREDENTIAL` path |
| Malformed base URL rejected | PASS | unit test |
| Built-in provider IDs cannot be overwritten by custom form | PASS | unit test |
| Removal requires confirmation | PASS | live test: `AI_CUSTOM_PROVIDER_REMOVE` without `confirm:true` fails |
| Removal does not delete unrelated providers/data | PASS | live test: openai/ollama intact after removing custom provider |
| Removed provider's routing entries cleared | PASS | **bug fixed**: `taskFallbacks` entries now deleted, not silently re-pointed |
| Permissions unchanged | PASS | no new manifest permissions added for this feature |
| No unsafe DOM injection | PASS | no `innerHTML`/`dangerouslySetInnerHTML` in new UI code (React state-driven) |
| Browser restart persistence | PARTIAL | storage is `chrome.storage.local` (persistent by design); automated restart not exercised in this milestone |

## Findings fixed during implementation
1. Export included provider-level `apiKey` fields → scrubbed.
2. Removed custom provider left stale `taskFallbacks` → deleted.
3. Custom headers could contain credentials → rejected.

## Residual risks
- Local profile encryption is not hardware-backed (documented in the UI disclosure).
- Real hosted-provider keys were not available, so key-rotation behaviour against a live provider is unverified.
- Per-profile isolation relies on Chrome profile separation of `chrome.storage.local`/IndexedDB; multi-user shared profiles are not separately isolated inside one browser profile.
