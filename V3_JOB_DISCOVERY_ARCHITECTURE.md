# V3.0 — Unified Job Discovery Architecture (Milestone 1)

**Status:** Milestone 1 implemented; Milestones 2–6 planned, not implemented.
**Branch:** `v3/job-discovery-matching` from `7ac367e`. Rollback: `releases/ai-jobpilot-pro-v2.0.0.zip` (untouched).

## Architecture (additive — no v2 module rewritten)

```
Public/User job data
   │
   ├── v2: job-sources.ts (normalizeJob, parseUserImport) ──┐
   ├── v2: job-discovery.ts (dedupe/expire/filter) ────────┤
   │                                                        ▼
   └── NEW: v3 job-store-v3.ts ── toJobRecord() ──> JobRecordV3
              (chrome.storage.local key: v3_jobs, in-memory Node fallback)
                   │  upsertJobsV3 (dedupe by company|title|location|canonicalURL|source)
                   │  getJobsV3 / getJobV3 / setJobStatusV3 / deleteJobV3 / clearJobsV3
                   │  filterJobsV3 / sortJobsV3
                   ▼
       NEW: matching-v3.ts ── V3Weights (8 spec factors)
                   │  normalizeV3Weights → toV2Weights
                   ▼
       EXISTING: job-matching.ts ── scoreJob/rankJobs (12 deterministic factors)
                   │  MatchResult { score, category, factors[], missingSkills, explain() }
                   ▼
       EXISTING v2-handlers.ts (+ 10 new V3_* message types)
                   ▼
       Dashboard (Phase E — later milestone; not yet wired)
```

## Reuse decisions (no duplicates created)

| Need | Existing module used |
|---|---|
| Job normalization / source capabilities | `job-sources.ts`, `job-discovery.ts` |
| Scoring / ranking | `job-matching.ts` (`scoreJob`, `rankJobs`, `normalizeWeights`) |
| Match result types | `v2-contracts.ts` (`MatchResult`, `ScoringWeights`) |
| Candidate profile | `profile-manager.ts` (`getProfile`, `getProfileForAutofill`) |
| Resume generation | `resume-studio.ts` → `resume-generator.ts` |
| Application tracker | `application-tracker.ts`, `workflow.ts` |
| Storage | `storage.ts` pattern (v3 uses its own `chrome.storage.local` key to avoid touching v1 data) |
| AI | `ai-router.ts` (v3 matching is deterministic by design; AI optional later) |

## Files created (Milestone 1)
- `src/lib/job-store-v3.ts`
- `src/lib/matching-v3.ts`
- `tests/unit-v3-milestone1.mjs`

## Files modified (Milestone 1)
- `src/background/v2-handlers.ts` — 10 new message types + handlers; additive only.

## Data model highlights
- Preserves all v2 `DiscoveredJob` fields, adds normalized fields, explicit-only salary numbers, skills arrays, seniority/industry, `lastVerifiedAt`, `status`, `dedupeKey`, `sourceError`.
- Missing fields are `undefined` ("unknown"), never guessed. Salary numbers come only from explicit numeric fields; free-text salary is preserved verbatim on `salary`.
- Dedupe key: hash of normalized `company|title|location|canonicalUrl|source`; canonical URL strips fragment + common tracking params.

## Reliability / security
- Import dedupes and merges without overwriting user-owned `status`, `savedAt`, `appliedAt`.
- No network calls, no scraping, no credentials, no secrets in the new modules.
- Storage uses `chrome.storage.local` with an in-memory fallback for Node tests; no new permissions.

## Next milestones (not implemented)
2. Source adapter framework + first permitted source + error/status handling.
3. Job discovery dashboard, filters, saved jobs, job details.
4. Candidate profile integration + AI job analysis.
5. Resume Studio / cover letter / application assistant wiring.
6. Regression, security, performance, documentation.
