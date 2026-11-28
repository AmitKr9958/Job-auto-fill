# AI JobPilot Pro — Extension Guide

## Build

```bash
cd apps/extension
npm install
npm run dev      # build to dist/
npm run typecheck
npm run lint
```

**Load in Chrome:** `chrome://extensions` → Developer mode → **Load unpacked** → select `dist/`.

## Architecture

- **Manifest V3** (`manifest.json`): service worker (`background/`, `src/background/`), content scripts (`content/`), popup (`popup/`), side panel (`side_panel/`), shared UI/components + `lib/` (messaging, ai-client, prefs, storage).
- **React + TypeScript + Vite + Tailwind** for UI.

## Key Modules

| Module | Responsibility |
|---|---|
| `background/` | Service worker: sync status, message routing, analytics, browser session keep-alive |
| `content/` | Page injection: job detection, form detection, field enumeration |
| `popup/` | Compact UI: detected job, company, title, match score, resume select, autofill, AI assistant, status, sync |
| `side_panel/` | Full form-mapping panel: detected fields, mapping, suggested answers, resume selection, progress, missing fields, approval/submit |
| `lib/messaging` | `sendMessage()` / `onMessage()` channel to backend API |
| `lib/ai-client` | Provider-agnostic AI (reuse backend contract) |
| `lib/storage` | Chrome Storage for prefs + session state |

## Runtime Flows

**Job detection:** content script inspects the page for job posting elements (title, company, location, JD). Posts a `detect-job` message → extension popup shows detected job + match score.

**Form detection:** traverses DOM (with `MutationObserver` for dynamic fields), enumerating inputs/selects/textareas + labels/placeholders/ARIA. Posts `form-detected` → side panel shows fields.

**Field mapping:** applies semantic rules (labels/names/placeholders/ARIA/DOM/context) + AI-assisted classification. Side panel shows mapping + allows manual correction.

**Autofill workflow:** `Autofill` button → assisted mode fills personal/professional fields + AI-generated screening answers → **review screen** → explicit user authorization → submit → verify confirmation → sync result to backend.

## Safety

- **No CAPTCHA/bot-detection bypass** — pause on those and require human review.
- **No passwords/OTPs** — minimal permissions.
- **Verification** — do not claim a form was filled unless values verified.
- **Approval policy enforced** — submissions only after explicit authorization.
- **Minimum permissions only** (actively requested hosts; storage; tabs; scripting).

## Packaging

```bash
npm run build
# produce dist/ containing manifest.json + assets
# (zip for Chrome Web Store, or load unpacked for local dev)
```

## DevOps

- Lint + typecheck in CI.
- Chrome Web Store packaging + versioning for production distribution.
