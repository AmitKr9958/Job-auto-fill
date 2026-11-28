# V3.0 — Intelligent Job Matching Engine (Milestone 1)

**Status:** implemented by extending the existing v2 deterministic engine; no new scoring engine created.

## Weight model

The v3 spec defines eight user-facing factors. `matching-v3.ts` maps them onto the existing 12-factor engine so the proven, tested scoring code remains the single source of truth:

| v3 factor | Default | Mapping to v2 engine factors |
|---|---:|---|
| Technical skills | 25% | `technical` 72% + `requiredSkills` 28% |
| Relevant experience | 20% | `experience` 100% |
| Job title similarity | 15% | `title` 100% |
| Seniority | 10% | `seniority` 100% |
| Industry experience | 10% | `industry` 100% |
| Required qualifications | 10% | `education` 50% + `preferredSkills` 50% |
| Location & work mode | 5% | `location` 100% |
| Salary preference | 5% | `salary` 100% |

`normalizeV3Weights()` clamps negatives to 0, caps at 1, and renormalizes to exactly 1.0. `toV2Weights()` then calls the v2 `normalizeWeights()` again — double-safe against malformed user preferences.

## Score calculation (worked example)

Input (strong match):
```
title: "Senior Power BI Developer"
description: "Power BI DAX SQL Microsoft Fabric"
requiredSkills: [Power BI, DAX, SQL]
location: Delhi NCR, workMode: hybrid, seniority: senior
profile: skills [Power BI, DAX, SQL, Microsoft Fabric], 7 yrs relevant, 11 yrs total,
         targetRoles [Power BI Lead], location Delhi NCR, minSalary 1,500,000
```

Flow:
1. `normalizeV3Weights(undefined)` → the eight defaults above (sum 1.0).
2. `toV2Weights()` → e.g. `technical=0.18`, `requiredSkills=0.07`, `experience=0.20`, `title=0.15`, `seniority=0.10`, `industry=0.10`, `education=0.05`, `preferredSkills=0.05`, `location=0.05`, `salary=0.05`, `leadership=0`, `resumeKeywords=0` (sum 1.0).
3. Existing `scoreJob(job, profile, weights)` computes each of the 12 factors as 0–100 from **actual field evidence**, multiplies by weight, sums → `score` (0–100).
4. Category: **Excellent 85–100 · Strong 70–84 · Possible 55–69 · Low <55**.
5. `MatchResult` carries `factors[]` (label, score, weight, weighted, evidence), `matchingSkills`, `missingSkills`, `experienceGaps`, `reasonsToApply`, `reasonsToAvoid`, `recommendedResumeVersion`, `applicationDifficulty`, `explain()`.
6. `explainMatchV3()` renders the top four weighted factors + skills/gaps into readable text. It **reuses** numbers from `MatchResult` — no AI invents the score.

## Anti-fabrication guarantees
- Missing data scores a neutral 50 and its evidence says "no data" — a thin posting cannot look like a strong match.
- Missing skills/qualifications are reported as gaps, never added to the profile or resume.
- Salary numbers are never inferred from prose; free-text salary stays free text.
- Posting dates are never inferred; unknown dates stay unknown.

## User control
- `V3_WEIGHTS` message returns defaults or normalizes a supplied partial map.
- `V3_MATCH_SCORE` / `V3_MATCH_RANK` accept optional `weights` and return explanations.
- Weight persistence in the candidate profile is a later milestone (Phase D); currently weights can be supplied per request.

## AI usage (Phase G — later milestone)
The deterministic score is always available, even with no provider configured. AI may later be used for semantic skill extraction and explanation wording only, via the existing `ai-router.ts` with fallback — never to generate the numeric score.

## Verification
See `V3_TEST_REPORT.md`. Milestone 1 unit suite: 15/15 PASS, including strong-vs-weak ordering, custom weights, grounded explanation, neutral missing data, and no NaN.
