# Jobright AI — Competitive Analysis for AI JobPilot Pro v2

**Date:** 2026-11-28
**Method:** Jobright capabilities below are taken **only** from its own public pages, retrieved during this analysis. Third-party reviews and marketing statistics are labelled separately and are not treated as verified product facts. AI JobPilot Pro capabilities are taken from direct source inspection and the independently reproduced `PRODUCTION_READINESS_REPORT.md`.

**Legal/ethical note:** this analysis describes publicly documented functionality only. No Jobright branding, interface, copy, proprietary content or IP is reproduced. Our strategy is to compete through transparency, user control, provider flexibility and reliability — not imitation.

---

## 1. Jobright AI — publicly verified capabilities

Sources (official, retrieved 2026-11-28):
- `https://jobright.ai/` — product homepage
- `https://jobright.ai/job-autofill` — autofill product page
- `https://jobright.ai/tools/ai-job-apply` — AI job application tool page
- `https://jobright.ai/tools/cover-letter-generator` — cover letter tool page
- `https://jobright.ai/compare/jobcopilot` — official feature comparison page
- Chrome Web Store listing (official publisher `jobright.ai`, version 1.27.2, updated 2026-11-26)

| Area | Publicly documented capability | Source |
|---|---|---|
| AI job discovery | "Personalized AI Job Matches" matched to real skills; "early alerts"; claims 8,000,000+ total jobs / 400,000+ daily new jobs (self-reported figures) | homepage |
| Multi-platform search | "Job Search Across Boards" (official comparison page); exact board list **not** documented on the retrieved pages | compare page |
| Job recommendations | Proactive discovery, scoring and ranking by AI ("Orion" copilot) | homepage, compare page |
| Resume-to-job matching | "Match Score" / "ATS Score / Match Rate"; fit based on skills, not title only | autofill page, compare page |
| ATS resume optimization | "Job Specific Tailored Resume", "passes ATS", keyword detection, ATS score improvement; "6 seconds" generation claim | homepage, CWS listing |
| AI resume generation | "AI Custom Resume Generation" | compare page |
| Cover letter generation | AI cover letter tailored to resume + job; **conversational editing** via chat | cover letter page |
| Application autofill | 1-click autofill across "all major ATS"; CWS: instant completion on thousands of ATS sites | autofill page, CWS |
| Screening answers | "complete any missing answers" in the review-and-submit flow; no detailed screening-answer engine documented | ai-job-apply page |
| Application tracking | "Smart Job Match & Tracker — track every application in one place" | CWS listing |
| Interview preparation | "master every interview"; "AI mock interviews, company research, personalized talking points" | homepage, compare page |
| Career recommendations | Orion 24/7 AI career copilot; company research | homepage, compare page |
| AI model flexibility | **Not documented** on retrieved pages (appears to be a fixed first-party AI) | — |
| Job alerts/notifications | "Instant Job Alerts Only in Jobright" (official comparison claim) | compare page |
| Salary/company intelligence | Company research mentioned; salary intelligence **not explicitly documented** on retrieved pages | compare page |
| Insider referrals | "Get Your Insider Referrals" — finds alumni / hiring managers; 4X claim is self-reported | homepage |
| Auto-apply | Marketing varies by page: homepage says "You Apply"/"review and submit"; comparison page says "auto-applies". Treat as **ambiguous** — do not claim a verified capability. | homepage vs compare page |

**Unverified/self-reported:** all numeric claims (3M users, 3x interviews, 80% time saved, 10M applications autofilled, 4X referrals, No.1 choice) are marketing figures on Jobright's own site — not independently validated here.

---

## 2. AI JobPilot Pro v2 — existing capabilities (source-verified)

| Area | Capability | Verification status |
|---|---|---|
| AI job discovery | `job-discovery.ts` + `job-sources.ts`: user-assisted import, normalize, dedupe, expiry, filters. 12 source capability records. | Unit 17/17 + v2 integration 15/15; **no live platform** |
| Multi-platform search | Identified sources: LinkedIn public, Naukri, Indeed, Wellfound, Glassdoor, Foundit, Instahyre, Cutshort, Hirist, company pages, ATS boards — but non-permitted sources are **user-assisted import only** | Synthetic only; honest mode flags |
| Job recommendations | `career-assistant.ts` grounded intents + `job-matching.ts` ranking | Unit 21/21 + 9/9 |
| Resume-to-job matching | Transparent 12-factor score 0–100; weights; categories; per-factor evidence; reasons apply/avoid | Unit 9/9; deterministic, not arbitrary |
| ATS resume optimization | `resume-generator.ts`: keyword extraction, ATS score, professional summary, experience bullets; `resume-studio.ts` adapter (this release) | Engine exists; **real-file E2E not tested** |
| AI resume generation | `generateJobSpecificResume` + DOCX export | Code + build verified; E2E export not run |
| Cover letter generation | `generateCoverLetter` (AI) + deterministic grounded draft; now wired (this release) + editable UI | Newly wired; needs browser test |
| Application autofill | `form-engine.ts`, `form-fields.ts`, ATS adapters; assisted autofill with overwrite=false | CDP 36/36 on synthetic fixtures |
| Screening answers | `answer-library.ts` + `JOBPILOT_ANSWER_QUESTION`; grounded via profile | AI-mocked 3/3; real AI env-blocked |
| Application tracking | `application-tracker.ts`: statuses, follow-ups, interviews, offers, stats, export | Functional test PASS; export E2E not run |
| Interview preparation | `interview-prep.ts`: grounded questions, 30-day plans, checklists | Unit 21/21 |
| Career recommendations | `career-assistant.ts` 13 intents, grounded answers | Unit 21/21 + v2 integration |
| AI model flexibility | 14 providers, discovery, task routing, fallback, usage, encrypted credentials — **unique differentiator** | AI-mocked 3/3; no real keys used |
| Job alerts/notifications | Saved-search schedule metadata stored; **no background scheduler implemented** | Data model only — gap |
| Salary/company intelligence | Matching includes salary/location factors; `company-intel.ts` evidence-gated; watchlist | Synthetic; no live data |
| Insider referrals | Not implemented | Gap (also ethically sensitive — requires platform permission) |
| Auto-apply | Deliberately absent; final submission requires explicit authorization | Verified in CDP: no submission triggered |

---

## 3. Feature parity matrix

Legend: **Ahead** = we have a verified advantage; **Parity** = both have it (verification differs); **Behind** = Jobright documents it, we lack it; **Unverified** = cannot confirm from public sources.

| # | Area | Parity | Notes |
|---|---|---|---|
| 1 | AI-powered job discovery | Behind | Jobright has a live job graph; ours is user-assisted import only. Our advantage: no ToS/anti-bot bypass. |
| 2 | Multi-platform job search | Behind | Jobright claims cross-board search; ours lists 12 sources but does not crawl non-permitted ones. |
| 3 | Intelligent job recommendations | Parity | Both score/rank; ours is transparent and user-weighted. |
| 4 | Resume-to-job matching | Parity/Ahead | Ours publishes 12 factors + evidence; Jobright advertises a Match Score but no public methodology. |
| 5 | ATS resume optimization | Parity | Both have keyword/ATS scoring; ours never adds missing facts. |
| 6 | AI resume generation | Parity | Both generate tailored resumes; ours has version metadata + DOCX export. |
| 7 | Cover letter generation | Parity → catching up | Jobright has conversational editing; ours now has editable draft (this release) but no chat refinement. |
| 8 | Application autofill | Parity (synthetic only) | Both target major ATS; ours verified only on fixtures, with explicit user authorization. |
| 9 | Screening question assistance | Parity | Both assist; ours has an approved-answer library and grounding rules. |
| 10 | Application tracking | Parity | Both track applications; ours has rich status/follow-up/interview model. |
| 11 | Interview preparation | Parity | Both have mock questions/company research claims; ours is grounded in local data, no live research. |
| 12 | Career recommendations | Parity | Orion vs local career assistant; ours is offline/private by default. |
| 13 | AI model flexibility | **Ahead** | 14 providers incl. Ollama/LM Studio/custom OpenAI-compatible endpoints; not documented for Jobright. |
| 14 | Job alerts and notifications | Behind | Jobright advertises instant alerts; ours stores schedules but has no scheduler. |
| 15 | Salary and company intelligence | Behind/Parity | Jobright has company research; ours has evidence-gated company facts + salary factors, no live salary data. |
| — | Insider referrals | Behind | Publicly documented by Jobright; not implemented here (and permission-sensitive). |
| — | Automatic submission | Deliberate difference | Jobright messaging is ambiguous; ours requires explicit approval and never auto-submits. |

---

## 4. Missing capabilities (highest competitive impact)

1. **Live job discovery** with official/permitted APIs and saved-search scheduling.
2. **Real job alerts/notifications** (data model exists, scheduler missing).
3. **Conversational cover-letter editing** (Jobright's clearest UX edge in this area).
4. **Company/salary intelligence** from legitimate public sources.
5. **Insider referral discovery** — only if implemented via permitted, public data and user consent.
6. **Live ATS verification** against real platforms (currently synthetic-only).

---

## 5. Unique opportunities / competitive advantages

- **Multi-model user control:** 14 providers, local models, task-based routing, fallback, usage tracking, encrypted credentials. Competes on user sovereignty, not locked-in AI.
- **Transparent matching math:** every point of the 0–100 score has a named factor, weight, and grounded evidence; users can change weights. Jobright publishes no comparable methodology.
- **No-fabrication guarantee:** missing keywords/achievements are reported, never invented. Every major resume change is explained.
- **Local-first privacy:** profile, jobs, scores and AI answers stay in browser storage; no account required; no data sales.
- **Explicit authorization gate:** final submission always requires user approval; automation can be paused; no CAPTCHA/auth bypass.
- **Open, inspectable architecture:** additive modules and auditable test suites; releases are reproducible from a clean Git baseline.

---

## 6. Prioritized development roadmap (proposals only — not implemented in this milestone)

| Priority | Feature | Complexity | Rationale | Status |
|---|---|---|---|---|
| P0 | Finish v2.1 defect repair + test | Low | Release blocker | **Done this milestone** |
| P1 | Real alert scheduler on saved searches | Medium | Closes the "instant alerts" gap using existing `saved-search.ts` | Plan only |
| P1 | Live job discovery via official APIs / permitted browser flows | High | Biggest functional gap; must respect ToS/robots/auth | Plan only |
| P1 | Live ATS verification program under user-authorized accounts | Medium | Converts synthetic claims into evidence | Plan only |
| P2 | Conversational cover-letter refinement | Medium | Parity with Jobright's standout UX | Plan only |
| P2 | Company/salary intelligence from permitted public sources | Medium/High | Evidence-gated, no invented data | Plan only |
| P2 | Resume version comparison UI + PDF export | Medium | Uses existing engine | Plan only |
| P3 | Optional host permissions instead of `<all_urls>` | Medium | Least-privilege improvement | Plan only |
| P3 | Insider-referral discovery (permitted sources only) | High | Permission-sensitive; defer | Plan only |

---

## 7. Claims we must NOT make

- "Works on all ATS platforms" — only 3 adapters are synthetic-tested; 6 are adapter-only.
- "Live job discovery across Naukri/Indeed/etc." — those are user-assisted import only.
- "Auto-applies to jobs" — our design deliberately requires explicit user authorization.
- "Industry-leading match accuracy" — our score is explainable, not empirically validated against hiring outcomes.
- Jobright's numeric marketing figures — self-reported, not verified here.

---

## 8. Verification record

- Web sources above were retrieved with a live HTTP fetch on 2026-11-28; official pages were prioritised.
- Jobright claims that appear only in third-party reviews were excluded.
- Where Jobright's own pages conflict (auto-apply language), the conflict is recorded rather than resolved in Jobright's favour.
- AI JobPilot Pro capabilities were cross-checked against source and the independently reproduced audit (150 passing checks).
