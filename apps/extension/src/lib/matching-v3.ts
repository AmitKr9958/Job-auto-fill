/**
 * v3 matching profile — maps the v3 spec's 8-factor weights onto the existing
 * v2 12-factor deterministic engine. No scoring logic is duplicated here.
 *
 * v3 spec weights: technical 25, experience 20, title 15, seniority 10,
 * industry 10, qualifications 10, location/work-mode 5, salary 5.
 */
import { DEFAULT_WEIGHTS, normalizeWeights, scoreJob, rankJobs } from "./job-matching";
import type { ScoringWeights, MatchResult } from "./v2-contracts";
import type { JobRecordV3 } from "./job-store-v3";

export interface V3Weights {
  technicalSkills: number;
  relevantExperience: number;
  titleSimilarity: number;
  seniority: number;
  industryExperience: number;
  requiredQualifications: number;
  locationWorkMode: number;
  salaryPreference: number;
}

export const DEFAULT_V3_WEIGHTS: V3Weights = {
  technicalSkills: 0.25,
  relevantExperience: 0.20,
  titleSimilarity: 0.15,
  seniority: 0.10,
  industryExperience: 0.10,
  requiredQualifications: 0.10,
  locationWorkMode: 0.05,
  salaryPreference: 0.05,
};

const KEYS = Object.keys(DEFAULT_V3_WEIGHTS) as (keyof V3Weights)[];

export function normalizeV3Weights(input?: Partial<V3Weights> | null): V3Weights {
  if (!input || typeof input !== "object") return { ...DEFAULT_V3_WEIGHTS };
  const clean: V3Weights = { ...DEFAULT_V3_WEIGHTS };
  let sum = 0;
  for (const k of KEYS) {
    const v = Number((input as any)[k]);
    clean[k] = Number.isFinite(v) && v >= 0 ? Math.min(1, v) : 0;
    sum += clean[k];
  }
  if (sum <= 0) return { ...DEFAULT_V3_WEIGHTS };
  for (const k of KEYS) clean[k] = clean[k] / sum;
  return clean;
}

/** Translate v3 user weights into the v2 engine's 12-factor map, preserving
 * the relative intent of each spec factor. Always renormalized by the engine. */
export function toV2Weights(v3: V3Weights): ScoringWeights {
  const w = normalizeV3Weights(v3);
  const raw: Partial<ScoringWeights> = {
    // technicalSkills 25 → technical 18 + requiredSkills 7
    technical: w.technicalSkills * 0.72,
    requiredSkills: w.technicalSkills * 0.28,
    // relevantExperience 20 → experience 20
    experience: w.relevantExperience,
    // titleSimilarity 15 → title 15
    title: w.titleSimilarity,
    // seniority 10 → seniority 10
    seniority: w.seniority,
    // industryExperience 10 → industry 10
    industry: w.industryExperience,
    // requiredQualifications 10 → education 5 + preferredSkills 5
    education: w.requiredQualifications * 0.5,
    preferredSkills: w.requiredQualifications * 0.5,
    // location/work mode 5 → location 5
    location: w.locationWorkMode,
    // salary 5 → salary 5
    salary: w.salaryPreference,
    leadership: 0,
    resumeKeywords: 0,
  };
  return normalizeWeights(raw);
}

/** Score one job with the v3 weight profile, using the existing engine. */
export function scoreJobV3(job: JobRecordV3 | any, profile: any, weights?: Partial<V3Weights> | null): MatchResult {
  return scoreJob(job, profile, toV2Weights(normalizeV3Weights(weights)));
}

/** Rank a set of jobs with the v3 weight profile. */
export function rankJobsV3<T extends { [k: string]: any }>(jobs: T[], profile: any, weights?: Partial<V3Weights> | null) {
  return rankJobs(jobs, profile, toV2Weights(normalizeV3Weights(weights)));
}

/** Build a compact, human-readable explanation from the engine's own output.
 * Never invents a score — every number comes from MatchResult. */
export function explainMatchV3(result: MatchResult): string {
  const lines = [
    `Overall match: ${result.score}/100 (${result.category}).`,
    ...result.factors
      .slice()
      .sort((a, b) => b.weighted - a.weighted)
      .slice(0, 4)
      .map((f) => `${f.label}: ${Math.round(f.score)}/100 at ${(f.weight * 100).toFixed(0)}% weight — ${f.evidence}`),
  ];
  if (result.matchingSkills.length) lines.push(`Matching skills: ${result.matchingSkills.join(", ")}.`);
  if (result.missingSkills.length) lines.push(`Missing skills (not assumed): ${result.missingSkills.join(", ")}.`);
  if (result.experienceGaps.length) lines.push(`Experience gaps: ${result.experienceGaps.join(", ")}.`);
  return lines.join("\n");
}

export { DEFAULT_WEIGHTS };
