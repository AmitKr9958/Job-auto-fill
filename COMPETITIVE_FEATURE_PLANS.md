# Phase 4 — Competitive Feature Implementation Plans (proposals, not implemented)

**Status:** planning only. No code in this milestone beyond the v2.1 defect repair (Phase 1) and version consistency (Phase 2). Each plan below requires explicit approval before implementation.

Baseline: `29cd92d` → working changes for v2.1 repair (resume-studio adapter, 2 handlers, dashboard panels, dynamic popup version). Competitive analysis: `JOBRIGHT_COMPETITIVE_ANALYSIS.md`.

---

## A. Intelligent Job Discovery Engine

**Goal:** discover jobs from legitimate sources without bypassing access controls.

**Existing foundation:** `job-sources.ts` (12 capability records), `job-discovery.ts` (normalize/dedupe/expire/filter), `saved-search.ts` (config + schedule metadata + run history), `v2-handlers.ts` (`JOB_DISCOVER`, `SEARCH_*`).

**Source access methods (documented per source):**

| Source | Access method | Limitations / compliance |
|---|---|---|
| LinkedIn | Public listing pages the user has navigated to; content-script extraction only | No crawling, no auth bypass, no scraping of private data; respect robots/ToS |
| Naukri / Indeed / Wellfound / Glassdoor / Foundit / Instahyre / Cutshort / Hirist | User-assisted import: user pastes JSON or `Title \| Company \| URL`; extension normalizes and labels source | No automated requests; user controls what data is supplied |
| Company career pages | User-provided URL or official public careers feed where permitted | Verify official domain; never invent career URLs |
| ATS boards (Workday/Greenhouse/Lever/etc.) | Public job-board endpoints where permitted, else user-assisted | Respect rate limits; no auth bypass |

**Proposed work:**
1. Add a `discovery-scheduler.ts` that reads `getDueSearches()` and emits a notification when a saved search is due (uses existing `notifications` permission).
2. Add an adapter interface `SourceAdapter { id, canRun(query), collect(query, ctx) }` and implement only permitted source adapters; all others remain `user-assisted-import`.
3. Add per-source rate-limit metadata and a circuit breaker; log only counts, never tokens/cookies.
4. UI: Discover panel shows source capability badges and "why this source is user-assisted" tooltips.
5. Tests: unit for scheduler/due logic, integration for import pipeline; **no live-site tests without authorization**.

**Complexity:** Medium–High. **Approval required.**

---

## B. AI Job Matching Engine (enhancement)

**Goal:** keep the transparent edge while adding parity features.

**Existing:** `job-matching.ts` — 12 factors, weights, categories, evidence, reasons, `explain()`.

**Proposed work:**
1. Add `suggestedActions[]` to `MatchResult` derived deterministically from missing skills/keywords (e.g. "Add verified Fabric experience if you have it; otherwise treat as a gap").
2. Add user-editable weight profiles stored in `profile-manager` (`scoringWeights`) and a UI editor in the Jobs panel.
3. Add salary/location/remote hard filters at ranking time (currently discovery filters; ranking should also honour them).
4. Add a "compare two jobs" view using two `MatchResult` explanations side by side.
5. Tests: weights still renormalize to 1; explain() names top factor; no NaN with missing data; filters exclude unknowns.

**Complexity:** Medium. **Approval required.**

---

## C. Job-Specific Resume Studio

**Goal:** complete the resume workflow without fabrication.

**Existing:** `resume-parser.ts`, `resume-generator.ts`, `resume-studio.ts` (adapter added in v2.1), `profile-manager.ts` resume metadata.

**Proposed work:**
1. Persist generated optimization results as resume versions in `profile-manager.resumes` with `jobContext`, ATS score, missing keywords, and a `changeLog[]`.
2. Add a version comparison view (original vs optimized) showing field-level diffs only for verified facts.
3. Add PDF export where supported (existing DOCX export via `docx`; PDF needs a permitted library or backend service).
4. Add an optional AI-rewrite toggle (`useAI`) with explicit disclosure; default off (already implemented in `resume-studio.ts`).
5. Add real-file E2E tests: upload a synthetic PDF/DOCX, parse, optimize, export, compare.
6. Enforce: missing keywords are reported, never inserted; every change has a reason string.

**Complexity:** Medium. **Approval required.**

---

## D. Universal Application Assistant

**Goal:** improve ATS coverage honestly.

**Existing:** `form-engine.ts`, `form-fields.ts`, `step-detector.ts`, `workflow.ts`, 9+ ATS adapters, CDP suite (36/36 synthetic).

**Proposed work:**
1. Add a verification ladder to `ATS_COMPATIBILITY.md`: `synthetic-tested` → `user-verified on real site` → `supported`; only user-verified real sites can be marked supported.
2. Add a "report an issue" flow that captures a redacted DOM signature (no personal data) for unsupported controls.
3. Improve validation-error detection: map common ATS error messages to field hints.
4. Add resume/cover-letter upload guidance that respects browser security (file picker requires user gesture; document this in UI).
5. Keep the final-submission authorization gate and pause-on-CAPTCHA/auth behaviours unchanged.
6. Tests: extend synthetic fixtures for Ashby/iCIMS/SmartRecruiters/Taleo/SuccessFactors/Oracle (currently adapter-only).

**Complexity:** Medium. **Approval required.**

---

## E. Cross-cutting release requirements (must accompany any of the above)

1. Regression suites must stay green: unit, CDP integration, AI mocked, Playwright functional, v2 integration, dashboard check.
2. No new secrets in source/bundles; `npm audit --omit=dev` remains 0 vulnerabilities.
3. No `eval`/`new Function` sinks; keep the build-time `stripDynamicCode` transform.
4. Version labels must derive from the manifest (popup fix pattern) to avoid drift.
5. Any new release ZIP must be built from `dist/` only, verified by extraction + hash comparison, and recorded in a new audit report. The v2.0.0 ZIP is the rollback point and must not be modified.

---

## Explicitly out of scope without further approval

- Implementing live scraping of any job platform.
- Bypassing CAPTCHA, authentication, anti-bot or website security controls.
- Automatic final submission without explicit user approval.
- Fabricating candidate experience, skills, achievements, or screening answers.
- Copying Jobright branding, interface, content or IP.
- Bumping the manifest version or creating a new release ZIP in this milestone.
