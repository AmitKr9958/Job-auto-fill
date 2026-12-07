# JobPilot Pro — Competitive Product Gap Analysis (vs. Jobright-Class Platforms)

**Repository:** `AmitKr9958/Job-auto-fill`  
**Branch:** `feature/production-hardening`  
**Scope:** Honest benchmark against commercial AI job-search & application-assistance platforms (Jobright-class expectations) with privacy-first, human-in-the-loop guarantees.

---

## 1. Strategic Positioning

JobPilot Pro differentiates on **verifiability, local AI privacy, encrypted candidate storage, and mandatory human submission control**:
- **Local-First AI:** Primary inference runs locally via Ollama (`127.0.0.1:11434`) or the loopback Companion Bridge (`127.0.0.1:11435`), with explicit opt-in (`hosted_consent=true`) required for hosted free-tier gateways (`openrouter` `:free` validated server-side, `groq`, `gemini`).
- **Human-in-the-Loop Safety:** Application submission in the API (`PUT /api/v1/applications/{id}/submit?confirm=true`) and Chrome extension strictly prohibits silent auto-submission, CAPTCHA/MFA bypassing, or credential fabrication.
- **Data Protection:** Resumes (`RESUME_ENCRYPTION_KEY`) and OAuth integration secrets (`OAUTH_ENCRYPTION_KEY`) use per-record AES-256-GCM encryption (`JPR1` envelope format), separate from JWT signing (`SECRET_KEY`).

---

## 2. Capability Parity Matrix

| Capability Domain | Implemented Reality | Jobright-Class Benchmark | Delivery Status in This Release |
|---|---|---|---|
| **Job Discovery** | Arbeitnow, Remotive, Adzuna (keyed), plus official public Greenhouse/Lever/Ashby JSON board connectors (`backend/app/services/job_sources.py`), canonical `jobs.url` dedupe, & saved searches | Multi-board ATS aggregation (Greenhouse/Lever/Ashby/public JSON feeds), role alerts | Implemented (`greenhouse:<slug>`, `lever:<slug>`, `ashby:<slug>` + `POST /api/v1/jobs/match/batch`) |
| **Explainable Job Matching** | Deterministic 9-factor scorer (`backend/app/services/match.py`) treating missing metadata neutrally (`0.5` / `0.25` when both sides blank), configurable weights (`CandidatePreferences.matching_weights_json`), and per-user `(user_id, job_id)` rows | Instant ranked feed using skills, seniority, location, salary & user weights | Implemented (`compute_match` + batch scoring across `/jobs` + scheduled `score_boost`) |
| **Resume Studio & Tailoring** | Encrypted upload/download (`JPR1`), in-memory DOCX/PDF/TXT parsing, extracted `/sections`, `ResumeVersion` `.md` + client-side ATS `.txt`/`.json` exports, `?jobId=` tailoring prefill | Interactive section builder, job-targeted tailoring, DOCX/PDF export | Core implemented; formatted server-side `.docx`/`.pdf` generator & inline section editor remain planned future enhancements |
| **AI Copilot, Screening & Interview Prep** | Grounded prompts + neutral template fallbacks on `AIUnavailableError` (`backend/app/services/ai.py`), Orion Career Assistant, Cover Letter, Screening Q&A, Interview Prep | Contextual copilot + screening bank + structured STAR prep | Implemented (explicit `provider` badge + Companion + backend proxy unified; `hosted_consent=true` enforced at router boundary) |
| **Chrome MV3 Extension Autofill** | Unified `form-engine.ts` + ARIA combobox verify + shadow DOM (`<=128`) & same-origin iframe traversal, `input[type="file"]` manual-picker gate, multi-step `step-detector.ts` + `STEP_ADVANCE`, popup screening drafts, & non-destructive backend sync (`v3.1.0`) | Multi-step ATS progression, file-upload prompting, two-way sync | Implemented & verified on Chrome CDP synthetic ATS fixtures (live authenticated vendor portals require manual session) |
| **Application Pipeline, Interviews & Analytics** | 13 application statuses, human-confirmed submission gate, `ApplicationEvent` audit trail, client-side formula-safe CSV export, `InterviewRecord` CRUD UI, reminder editor, `recharts` funnel & histogram on `/overview` | Visual funnel/trend charts, follow-up reminder UI, interactive interview log | Implemented cleanly (`/overview` date filters + charts; `/applications` interviews + reminders) |
| **Account Lifecycle, Preferences & Automation UI** | Login/Signup/Signout/Change Password, `token_version` cross-worker invalidation, `/forgot-password`, `/reset-password`, `/verify-email`, `PUT /users/me/preferences` UI, `/automation` schedules/runs/notifications UI | Self-service password reset, email verify, preference weights, alert schedules UI | Implemented across backend, DB (`e3f7a9c1b204`), and Next.js frontend |
| **Code Quality & Tooling** | ESLint 9 (`eslint-config-next` + `jsx-a11y` error enforcement with `--max-warnings=0`), `tsc --noEmit`, `pytest`, Playwright UI E2E, & Chrome CDP suite | Automated ESLint + `jsx-a11y` enforced in CI | Implemented cleanly across repo |

---

## 3. Intentional Non-Goals (Safety Boundaries)
- **No Unattended Auto-Apply:** JobPilot Pro will never silently click final submit on third-party ATS forms.
- **No Scraping / Anti-Bot Evasion:** Only official public JSON APIs and user-visited Chrome tabs are supported. Locked, authenticated, or CAPTCHA-gated portals pause cleanly and ask the user to complete manual steps.
- **No Silent Paid AI Fallback:** If local Ollama is offline and `hosted_consent` is false (or hosted quota fails), JobPilot Pro returns explicit `template` / offline state rather than billing paid APIs.
