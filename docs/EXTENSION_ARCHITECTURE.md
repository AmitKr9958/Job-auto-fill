# JobPilot Pro — Chrome Extension Architecture (MV3)

**Location:** `apps/extension/`  
**Target Platform:** Google Chrome Manifest V3 (`>= 120`, strictly Chrome-only; no Edge targets)  
**Bundler:** Vite + Rollup/esbuild orchestrator script (`apps/extension/build.mjs`) — bundles React, JSX, TypeScript, and static assets locally with zero remote CDN code (`0` eval, `0` source maps in release).

---

## 1. Execution Contexts

```
+-----------------------------------+       chrome.tabs.sendMessage       +-----------------------------------+
|      Background Service Worker    | <---------------------------------> |          Content Script           |
|   (`src/background/background.ts` |   (`JOBPILOT_AUTOFILL`,               |     (`src/content/content.ts`)    |
|     + `v2-handlers.ts` +          |    `JOBPILOT_UNIVERSAL_AUTOFILL`,     | - Page & ATS detection            |
|     `ai-config-handlers.ts`)      |    `JOBPILOT_SCAN_FIELDS`,            | - Shadow DOM + same-origin iframe |
| - Unified storage & backend sync  |    `STEP_DETECT_INTERNAL`,            |   field discovery (`form-engine`) |
| - AI provider routing & Ollama    |    `STEP_ADVANCE_INTERNAL`,           | - React/Vue/Angular input events  |
|   Companion / API fallback        |    `RESUME_PARSE_INTERNAL`)           | - Never clicks Final Submit       |
+-----------------+-----------------+                                     +-----------------------------------+
                  ^
                  | chrome.runtime.sendMessage
        +---------+---------+
        |                   |
        v                   v
+---------------+   +-------------------+
| Extension     |   | Chrome Side Panel |
| Popup (`380px`|   | (`side_panel.tsx`)|
|  quick action)|   | Full copilot, step|
+---------------+   | progress & review |
                    +-------------------+
```

---

## 2. Autofill & Safety Pipeline

1. **ATS Detection (`src/lib/ats-adapters.ts`, `page-detector.ts`):** Recognizes Greenhouse, Lever, Ashby, Workday, iCims, SmartRecruiters, LinkedIn Easy Apply boundaries, and generic career forms via DOM/URL signals.
2. **Step Detection (`src/lib/step-detector.ts`):** Pure DOM traversal (using standard `querySelectorAll` + `textContent` inspection — no jQuery pseudo-selectors like `:contains`) identifies wizard steps, Next/Continue buttons, and Submit/Apply buttons.
3. **Field Classification (`src/lib/field-classifier.ts`):** Maps labels, `aria-label`, `placeholder`, `name`, and `id` tokens against the candidate's unified `CandidateProfile` (`profile-manager.ts:getProfileForAutofill()`).
4. **Controlled Value Injection (`src/lib/form-engine.ts`):**
   - Dispatches native value setters + `input` / `change` / `blur` events compatible with React/Vue controlled components.
   - Verifies ARIA combobox & `<select>` selections post-write with async option polling (`select/option/aria-selected`).
   - Flags EEO/demographic/compensation/password/captcha/file-upload controls as `needs_review` (never sets `input[type="file"].value` programmatically; displays user file-picker guidance instead).
   - Never clicks final Submit automatically.
5. **Two-Way Sync (`background.ts`):** Synchronizes candidate profile (`/api/v1/users/me/profile`, `/me/work-experience`, `/me/education`, `/me/skills`), jobs (`/api/v1/jobs`), and applications (`/api/v1/applications`) with the authenticated FastAPI backend.

---

## 3. Packaging & Verification
- Output builds into `apps/extension/dist/` (`build.mjs`) and archives cleanly into `releases/ai-jobpilot-pro-v3.1.0.zip` with accompanying `.sha256` manifest.
- Automated verification consists of headless logic tests (`unit.mjs`, `unit-universal-engine.mjs`) and real Chromium Extension CDP tests (`tests/run-chrome-cdp.mjs`).
