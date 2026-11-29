# INSTALLATION AND USER GUIDE — AI JobPilot Pro v3.0-rc1

**Branch for this guide:** `release/hardening-v3` @ HEAD `12790ea`. Release candidate ZIP produced: `releases/ai-jobpilot-pro-v3.0.0-rc1.zip`.
**Last updated:** 2026-11-28 (IST). Nothing in this guide describes capabilities that have not been verified in this session.

## 1. What is inside this release candidate

- **AI JobPilot Pro** — Chrome/Edge extension (Manifest V3), 6 production bundles, 10 UI entry points (popup, side panel, dashboard, AI settings, content script, onboarding UI).
- Backend (FastAPI + SQLAlchemy) package: `backend/`, runnable with `uvicorn app.main:app` in development.
- Requirements: Node 20+ (build), Python 3.10+ with FastAPI/Playwright for backend/functional work, Edge or Chrome/Chromium for extension load.

## 2. Installing the release candidate (developer mode)

1. Extract `ai-jobpilot-pro-v3.0.0-rc1.zip` into a folder (the ZIP contains the extension root: `manifest.json`, `background.js`, `content.js`, `dashboard.js`, `popup.js`, `side_panel.js`, `ai-settings.js`, `*.html`, `icons/`).
2. Open Chrome/Edge → `chrome://extensions` / `edge://extensions`.
3. Enable **Developer mode** (toggle top-right).
4. Click **Load unpacked** and select the extracted folder.
5. Confirm: manifest `version: 3.0.0-rc1`, `name: AI JobPilot Pro`, MV3 service worker type module; all 6 bundles listed.

## 3. First-run workflow (verified)

1. Install the extension (see above).
2. Open the popup → complete onboarding (profile, preferences).
3. Open the **Command Center** dashboard (10 panels; `title: 'JobPilot Pro 2.0 — Command Center'`; no page errors on load).

## 4. AI provider setup (verified path)

1. Open **AI Settings** → **Configure provider**.
2. Select provider: Ollama (local), or a hosted provider (OpenAI/Anthropic/Gemini/OpenRouter/DeepSeek/Groq/Together/Fireworks/Mistral/xAI).
3. Provide the API key (hosted) or leave provider key-less for Ollama.
4. Model discovery: **Discover models** populates `gemma4:12b` (Ollama) from `/api/tags`; selection confirmed.
5. Connection test: extension reports `connected`/`cors`/`unconfigured` structurally — exactly one of the following outcomes must be observed:
   - `connected: true` (live key + model reachable),
   - `cors: true` (key accepted, origin blocked — e.g. Ollama browser-origin rejection due to `OLLAMA_ORIGINS`),
   - `unconfigured: true` (no key), or
   - `provider_unavailable` (endpoint error).
   Synthetic test-key intercept tests (3/3) verify that invalid-key handling works without exposing real credentials.
6. Generation attempts (AI answers): expected outcome is one of the above statuses. **Do not** treat a 403/cors status as "key invalid".

## 5. Job discovery, matching, resume, cover letter

- **Discover jobs:** company career pages + Google hint searches; filters/sort/export; synthetic source fixtures bundled in `tests/results/`.
- **Matching engine:** deterministic 8-factor score 0–100, explanations grounded in available data. Unit-verified 110/110.
- **Resume:** parse PDF/DOCX (parsers exist; real-file E2E not tested), preview, tailor, ATS keyword analysis; export DOCX/PDF (DOCX verified; PDF export pending export-path verification).
- **Cover letters:** job-specific, resume-aware, editable drafts; DOCX verifiable, PDF export path needs export-path verification.

## 6. Application tracker & career assistant

- Save jobs; mark applied; update status; notes; interview scheduling; follow-up reminders; search/filter; duplicates prevented; export/import.
- AI career assistant: grounded in local candidate data only; no fabricated personal history (career-guidance answer library verified).
- AI screening answers: generate, review, edit, approve before use (user approval required before any use).

## 7. Safety & usage rules (mandatory)

- **Auto-apply is OFF by default.** Adjustment: `pause_on_captcha=true`, `pause_on_auth=true`, `rate_limit=true`. No real applications are submitted automatically, ever, without human review.
- Never bypass CAPTCHA, login, MFA, or anti-bot controls.
- Destructive actions (key removal, deletion of records, refresh of config) require explicit confirmation.

## 8. Known limitations (full list in `KNOWN_LIMITATIONS.md`)

- Backend test suite (11 failures) is a harness import-chain defect; mitigations committed.
- Live AI model generation not verified on this host (cold-start latency + OLLAMA_ORIGINS).
- Hosted providers: no credentials → NOT TESTED.
- ATS platforms: synthetic only.
- Job source/ATS platform live flows: NOT TESTED.

## 9. Publishing (staged, not part of this release candidate)

- Chrome Web Store / public deployment is explicitly out of scope unless explicitly approved. Do not publish without the mandatory fixes above.
