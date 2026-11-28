# AI JobPilot Pro — Upgrade Audit (existing implementation)

## Existing implementation (verified)
- MV3 extension: `background.js` service worker, `content.js`, React `popup.html` / `side_panel.html`, 4 icons.
- Build: `build.mjs` builds each entry separately with `inlineDynamicImports`, deterministic filenames, no source maps.
- Libraries: `job-detection.ts` (metadata/filter/sort), `form-fields.ts` (field detection + semantic inference + autofill), `ai-client.ts` (single OpenAI-compatible client), `messaging.ts`, `storage.ts`.
- Safety: no auto-submit; `autoApply: false`; PII removed from bundles.
- Tests: `tests/unit.mjs` (9 checks), `tests/integration.mjs` (36 CDP checks), AI/backend harnesses, 4 synthetic ATS fixtures. Production ZIP already built and verified.
- No Playwright installed; the existing CDP harness already drives a real browser (actual input events, DOM verification, no mocks), so it is used instead of adding a heavy dependency.

## Missing capabilities (from the upgrade prompts)
1. Multi-provider AI Model Manager: 14 providers, user keys, masked credential storage, discovery, model switcher, task-specific routing, router modes, fallback, usage dashboard, dedicated AI Settings page.
2. Universal page detector (job detail / listing / form / registration / screening / upload), structured-data and SPA-navigation signals.
3. Weighted semantic field classifier with confidence, source, validation and approval status; sensitive-field denylist.
4. Deep DOM scanner: open Shadow DOM, same-origin iframes, custom controls, debounced MutationObserver, framework-compatible events + verification.
5. ATS adapter framework (generic default, adapters enhance but never gate), multi-step workflow state machine.
6. Manual mapping / review UI and progress indicators in popup and side panel.
7. Broader synthetic test suite (React, Angular, Vue, Shadow DOM, iframes, custom dropdowns, multi-step, screening, unknown layouts).
8. Resume PDF/DOCX parsing, job-specific DOCX/PDF export, and the full backend service catalogue are not present; these need a separate backend workstream.

## Files requiring modification
- `src/background/background.ts` — new AI/provider/form/workflow message handlers.
- `src/content/content.ts` — use universal detector + deep form engine; SPA handling.
- `src/popup/popup.tsx`, `src/side_panel/side_panel.tsx` — model switcher, settings entry, review/progress UI.
- `public/manifest.json` — AI settings page, optional host permissions.
- `build.mjs` — new AI settings entry point.
- `package/AUDIT_REPORT.md` — updated results.

## New modules
- `src/lib/providers.ts` — provider registry, endpoints, model discovery and error classification.
- `src/lib/credentials.ts` — separate local secret store, masking, redaction.
- `src/lib/ai-router.ts` — task routing, modes, fallback, usage records.
- `src/lib/page-detector.ts`, `src/lib/field-classifier.ts`, `src/lib/form-engine.ts`, `src/lib/ats-adapters.ts`, `src/lib/workflow.ts`.
- `src/ai-settings/ai-settings.tsx` + `public/ai-settings.html`.
- New fixtures and tests under `tests/`.

## Must preserve
- Existing message contract and working detection/autofill flow; all 45+ passing tests must stay green.
- No automatic form submission, no CAPTCHA/auth bypass, no fabricated experience, no credentials in public bundles or logs.
- Working popup, side panel, service worker, content script, build pipeline, and Web Store packaging.
