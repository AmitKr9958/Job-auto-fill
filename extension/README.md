# AI JobPilot Pro — Chrome Extension

Manifest V3, React, TypeScript, Vite, Tailwind. Detects jobs & application forms,
enumerates form fields, autofills from your master-resume profile, and hands the
completed application to you for review before submission.

## Build

```bash
cd extension
npm install
cp .env.example .env       # VITE_API_URL=http://localhost:8000/v1
npm run dev                # dev build
npm run build              # production build -> dist/
```

## Load in Chrome

1. `chrome://extensions` → Developer mode → **Load unpacked**
2. Select `extension/dist` (or `extension/public` for a flat load)
3. Sign in / connect the backend via the dashboard settings.

## Safety defaults

- Assisted mode by default (AI fills, then requests your review).
- No submission without your explicit authorization.
- Pauses on CAPTCHAs, auth walls, and unsupported pages.
