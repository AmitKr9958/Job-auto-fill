# AI JobPilot Pro 2.0 — Feature Implementation Plan

**Baseline:** Git checkpoint `b96c93d` (v1.0.0 production, 291 tracked files, clean tree).
**Spec source:** `pasted_content_2026-11-28_00-51-42-056_059e22.txt` (ends mid-sentence at §9; plan
covers the ten named modules and treats §9's intent as "assistant must use verified profile data").

## Governing constraints (non-negotiable)

1. Preserve all 20 existing lib modules and 71 background message types. Add, don't replace.
2. No fabrication: no invented jobs, companies, recruiters, achievements, skills, or scores.
3. No bypass: respect robots/ToS/rate limits/auth walls/CAPTCHA. No stealth automation.
4. Transparent scoring: every score shows its component breakdown; weights user-editable.
5. Final submission always requires explicit user authorization (already enforced in `workflow.ts`).
6. Never silently overwrite existing user field values (`form-engine.ts` already defaults overwrite=false).

## Reuse map (existing → 2.0)

| 2.0 module | Reuse | New work |
|------------|-------|----------|
| 1 Job Discovery | `job-detection.ts`, `storage.ts` (jobs), `messaging.ts` | `job-discovery.ts` source adapters, `saved-search.ts`, filters, dedupe, expiry |
| 2 Matching & Ranking | `job-detection.ts` (matchScore), `field-classifier.ts` (skills), `profile-manager.ts` | `job-matching.ts` transparent 12-factor score + weights + categories |
| 3 Company Intelligence | `ats-adapters.ts`, `storage.ts` | `company-intel.ts`, `company-watchlist.ts` (no invented data) |
| 4 Resume Optimization | `resume-parser.ts`, `resume-generator.ts` (keywords, ATS score) | keyword diff, change log, version history, PDF export, comparison |
| 5 Cover Letter | `resume-generator.ts:generateCoverLetter`, `ai-router.ts` | UI + versioning (engine already exists) |
| 6 Application Assistant | `form-engine.ts`, `form-fields.ts`, `step-detector.ts`, `workflow.ts`, 9 ATS adapters | validation-error detection, upload guidance polish |
| 7 Career Intelligence | `ai-router.ts`, `answer-library.ts`, `profile-manager.ts` | `career-assistant.ts` intent router over verified local data |
| 8 Tracking & Analytics | `application-tracker.ts` (stats) | `analytics.ts` funnel/time-series/funnel conversion |
| 9 Interview Prep | `ai-client.ts:generateInterviewQuestions`, `answer-library.ts` | `interview-prep.ts` question bank + plans grounded in job + profile |
| 10 AI Control Center | `ai-router.ts`, `providers.ts`, `credentials.ts`, `ai-settings.tsx` | unify into dashboard; task-model binding UI |

## Phases

**Phase A — Core new engines (pure, unit-tested, no UI)**
- A1 `job-matching.ts`: 12 weighted factors → 0–100, categories (85/70/55), reasons apply/avoid, explain() returning per-factor evidence. Weight config persisted.
- A2 `saved-search.ts`: search config CRUD + scheduler metadata (interval/nextRun), run history.
- A3 `company-intel.ts` + `company-watchlist.ts`: verify official career URL only from evidence; follow/unfollow; new-vacancy diffing.
- A4 `career-assistant.ts`: deterministic intent parser + grounded answer builder (queries local jobs/profile/apps; uses AI router only for phrasing, never for facts).
- A5 `analytics.ts`: funnel counts, stage conversion, response-rate, weekly activity.
- A6 `interview-prep.ts`: question generation from verified job description + profile; 30-day plan from missing skills only.

**Phase B — Discovery adapters (permitted sources only)**
- B1 `job-discovery.ts` orchestrator: query → adapters → normalize → dedupe → expire → rank.
- B2 Adapters with explicit capability flags: `linkedin-public`, `company-careers`, `ats-boards`; plus `manual-import` (user paste/URL) for sources without permitted automation (Naukri, Indeed, Glassdoor, Wellfound, Foundit, Instahyre, Cutshort, Hirist) — these are **not** auto-scraped; the engine imports user-provided data and labels it accordingly. This is deliberate: it respects ToS/anti-bot boundaries while still supporting the named sources.
- B3 Rate limiting + robots-awareness metadata; no CAPTCHA/auth bypass.

**Phase C — Background wiring**
- C1 Add message handlers for all new engines (job search/run, saved searches, match score, company watch, assistant query, analytics, interview plan) using `AI_*`/`JOBPILOT_*` naming consistent with existing.
- C2 Extend `STORAGE_KEYS` with new namespaces; keep backward compatibility with v1 data.

**Phase D — Unified dashboard UI**
- D1 New `dashboard.html` + `dashboard.tsx` (MV3 page, added to build entries + manifest `web_accessible_resources`/action link from popup).
- D2 Panels: Overview (analytics + today's jobs), Discover (saved searches + sources), Jobs (ranked list w/ score breakdown), Companies (watchlist), Resume/Cover letter, Applications, Interview, AI Control Center.
- D3 Popup becomes a compact launcher into the dashboard; side panel keeps assisted-autofill role.
- D4 Theme: professional, distinct visual identity (no Jobright branding mimicry), accessible contrast.

**Phase E — Tests & packaging**
- E1 Unit tests for matching (weights/categories/explain), dedupe/expiry, career-intent parsing, analytics math.
- E2 Playwright functional tests for dashboard flows against fixtures (real extension APIs).
- E3 Re-run full existing suite (unit/cdp/ai/playwright) — zero regressions.
- E4 Production build, manifest validation, v2.0 ZIP, updated AUDIT_REPORT, new git commit.

## Scope honesty

- Real-site job discovery (LinkedIn/Naukri/etc.) cannot be verified without authorized sessions and is explicitly labelled unverified; adapters that would violate ToS are replaced with user-assisted import, not silent scraping.
- AI generation remains environment-dependent (Ollama 403 for browser origins; hosted providers need user keys).
- v2.0 will be a genuine, working, testable extension — not a mockup — but "outperform Jobright" is a product goal, not a measurable claim this plan can certify.
