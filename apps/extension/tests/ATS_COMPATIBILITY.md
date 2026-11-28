# ATS Compatibility Matrix — AI JobPilot Pro v1.0.0

## Status vocabulary

| Status | Meaning |
|--------|---------|
| **Synthetic-fixture tested** | Verified against a local fictional fixture in `apps/extension/tests/fixtures/`. This does **not** prove compatibility with the real platform. |
| **Adapter implemented, unverified** | An adapter exists in `src/lib/ats-adapters.ts` but has not been run against either a synthetic fixture or a real site in this audit. |
| **Generic DOM engine** | No dedicated adapter; handled by the generic `form-engine.ts` / `form-fields.ts` engine. |
| **Real-site tested** | Verified against the live platform. **No real ATS platform was tested in this audit.** |

## Matrix

| Platform | Adapter | Synthetic fixture | Real site | Evidence / notes |
|----------|---------|-------------------|-----------|------------------|
| Workday | `workday` (implemented) | ✅ Tested — `workday.html` | ❌ Not tested | CDP suite: detection, 11 fields tagged, 10-field autofill, dynamic-field rescan PASS. |
| Greenhouse | `greenhouse` (implemented) | ✅ Tested — `greenhouse.html` | ❌ Not tested | CDP suite: detection, 12 fields tagged, 7-field autofill, dynamic field PASS. |
| Lever | `lever` (implemented) | ✅ Tested — `lever.html` | ❌ Not tested | CDP suite: detection, 9 fields tagged, 4-field autofill PASS. |
| Ashby | `ashby` (implemented) | ❌ No fixture | ❌ Not tested | Adapter implemented; unverified. |
| iCIMS | `icims` (implemented) | ❌ No fixture | ❌ Not tested | Adapter implemented; unverified. |
| SmartRecruiters | `smartrecruiters` (implemented) | ❌ No fixture | ❌ Not tested | Adapter implemented; unverified. |
| Taleo | `taleo` (implemented) | ❌ No fixture | ❌ Not tested | Adapter implemented; unverified. |
| SuccessFactors | `successfactors` (implemented) | ❌ No fixture | ❌ Not tested | Adapter implemented; unverified. |
| Oracle Recruiting | `oracle` (implemented) | ❌ No fixture | ❌ Not tested | Adapter implemented; unverified. |
| Custom career portal | `generic` DOM engine | ✅ Tested — `generic.html`, `vanilla.html`, `unusual_fields.html`, `ambiguous_fields.html`, `multi_step.html`, `custom_controls.html`, `shadow_dom.html`, `iframe_form.html`, `dynamic_fields.html`, `required_fields.html`, `screening_questions.html`, `resume_upload.html`, `react_form.html`, `vue_form.html`, `angular_form.html` | ❌ Not tested | Generic engine covers common controls, custom dropdowns, Shadow DOM, same-origin iframes, dynamic fields. |

## Additional adapters implemented (beyond requested matrix)

`jobvite`, `bamboohr`, `jazzhr`, `recruitee`, `breezy`, `workable`, `adp`, `ukg`, `naukri`, `foundit`, `linkedin` — all implemented in `ats-adapters.ts`, none verified against real sites in this audit.

## LinkedIn

The `linkedin` adapter covers **permitted flows only** (job posting detection and data extraction on pages the user is already authorized to view). The extension does not auto-submit applications, does not bypass authentication or anti-bot controls, and pauses on CAPTCHA/auth walls.

## Critical caveat

**Synthetic fixtures prove the extension's form engine works against representative DOM structures. They do NOT establish production compatibility with Workday, Greenhouse, Lever, Ashby, iCIMS, SmartRecruiters, Taleo, SuccessFactors, or Oracle Recruiting.** Real ATS platforms use authenticated sessions, proprietary widgets, cross-origin iframes, and anti-automation controls that cannot be validated locally. Real-site compatibility remains **unverified**.

## Unsupported controls → manual fallback

When a control is not supported (e.g. cross-origin iframe, custom third-party widget, CAPTCHA, authentication gate), the extension emits a structured explanation via `JOBPILOT_PAGE_CONTEXT` (`inaccessibleFrames`, `needsReview`, `highConfidence` counts) and the UI presents fields for manual completion. It never bypasses browser security or site controls.
