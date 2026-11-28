/**
 * AI JobPilot Pro 2.0 — transparent 12-factor job matching / ranking engine.
 *
 * Design rules (deliberate, testable):
 *  - Pure and offline. No chrome APIs, no network, no AI calls.
 *  - Every evidence string is derived from fields actually present in the
 *    supplied job/profile. Nothing is inferred about people or companies.
 *  - Missing data scores a neutral 50 and the evidence explicitly says
 *    "no data" so a thin posting can never look like a strong match.
 *  - Weights are normalized before scoring, so partial/custom weight maps
 *    are safe to pass in.
 */

import type {
  FactorScore,
  MatchCategory,
  MatchResult,
  ScoringWeights,
} from "./v2-contracts";

export type FactorKey = keyof ScoringWeights;

/** Deliberately permissive: real postings come from many adapters with different shapes. */
export interface JobLike {
  [key: string]: any;
}
export interface ProfileLike {
  [key: string]: any;
}

const FACTOR_KEYS: FactorKey[] = [
  "title",
  "requiredSkills",
  "preferredSkills",
  "experience",
  "industry",
  "education",
  "location",
  "salary",
  "seniority",
  "technical",
  "leadership",
  "resumeKeywords",
];

const FACTOR_LABELS: Record<FactorKey, string> = {
  title: "Title",
  requiredSkills: "Required skills",
  preferredSkills: "Preferred skills",
  experience: "Experience",
  industry: "Industry",
  education: "Education",
  location: "Location",
  salary: "Salary",
  seniority: "Seniority",
  technical: "Technical depth",
  leadership: "Leadership",
  resumeKeywords: "Resume keywords",
};

/** Weights sum to exactly 1.0 across all 12 factors. */
export const DEFAULT_WEIGHTS: ScoringWeights = {
  title: 0.12,
  requiredSkills: 0.2,
  preferredSkills: 0.07,
  experience: 0.12,
  industry: 0.05,
  education: 0.05,
  location: 0.08,
  salary: 0.06,
  seniority: 0.06,
  technical: 0.08,
  leadership: 0.05,
  resumeKeywords: 0.06,
};

// ---------------------------------------------------------------------------
// Small, dependency-free helpers
// ---------------------------------------------------------------------------

const clamp = (n: number, lo: number, hi: number): number =>
  Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo;
const score100 = (n: number): number => Math.round(clamp(n, 0, 100));
const round2 = (n: number): number => Math.round(n * 100) / 100;

function str(v: any): string {
  if (v == null) return "";
  if (typeof v === "string") return v.trim();
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return "";
}

/** Raw first present value, including arrays and nested metadata bags. */
function pickValue(source: any, keys: string[]): any {
  if (!source || typeof source !== "object") return null;
  const containers = [source, source.metadata, source.details, source.job, source.data];
  for (const key of keys) {
    for (const c of containers) {
      if (c && typeof c === "object" && c[key] != null && c[key] !== "") return c[key];
    }
  }
  return null;
}
function pick(source: any, keys: string[]): string {
  return str(pickValue(source, keys));
}

function dedupe(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    const s = str(v);
    if (!s) continue;
    const k = s.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(s);
  }
  return out;
}

function asList(v: any): string[] {
  if (v == null) return [];
  const raw: any[] = Array.isArray(v) ? v : [v];
  const out: string[] = [];
  for (const item of raw) {
    if (item == null) continue;
    if (typeof item === "object") {
      const name = str((item as any).name ?? (item as any).skill ?? (item as any).title);
      if (name) out.push(name);
      continue;
    }
    for (const part of String(item).split(/[,;|\n\r]+/)) {
      const t = part.trim();
      if (t && t !== "-") out.push(t);
    }
  }
  return dedupe(out);
}

const STOP_WORDS = new Set([
  "a", "an", "the", "and", "or", "of", "to", "in", "for", "with", "at", "by",
  "from", "on", "we", "our", "you", "your", "is", "are", "will", "be", "as",
  "it", "that", "this", "have", "has", "role", "roles", "position", "positions",
  "job", "jobs", "opening", "openings", "career", "careers", "required",
  "preferred", "minimum", "min", "years", "year", "yrs", "experience",
  "skills", "skill", "strong", "knowledge", "working", "ability", "plus", "etc",
]);

function norm(s: string): string {
  return str(s)
    .toLowerCase()
    .replace(/[^a-z0-9+#.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokens(s: string): string[] {
  return norm(s)
    .split(" ")
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));
}

function overlap(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0;
  const bs = new Set(b);
  const inter = a.filter((t) => bs.has(t)).length;
  return inter / new Set([...a, ...b]).size;
}

function containsAllTokens(needle: string, haystack: string): boolean {
  const nt = tokens(needle);
  if (!nt.length) return false;
  const ht = new Set(tokens(haystack));
  return nt.every((t) => ht.has(t));
}

function skillEquivalent(a: string, b: string): boolean {
  const na = norm(a);
  const nb = norm(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (na.length >= 3 && nb.length >= 3 && (na.includes(nb) || nb.includes(na))) return true;
  return containsAllTokens(na, nb) || containsAllTokens(nb, na);
}

const KNOWN_SKILLS = [
  "python", "java", "javascript", "typescript", "c++", "c#", "go", "rust", "php",
  "react", "angular", "vue", "next.js", "spring boot", "django", "fastapi",
  ".net", "node.js", "express", "docker", "kubernetes", "terraform", "jenkins",
  "git", "ci/cd", "aws", "azure", "gcp", "sql", "postgresql", "mysql", "mongodb",
  "redis", "snowflake", "bigquery", "power bi", "tableau", "looker", "databricks",
  "spark", "kafka", "airflow", "machine learning", "tensorflow", "pytorch",
  "pandas", "numpy", "rest api", "graphql", "microservices", "excel", "leadership",
  "agile", "scrum", "communication",
];

const KNOWN_INDUSTRIES = [
  "information technology", "analytics", "finance", "banking", "healthcare",
  "education", "retail", "manufacturing", "consulting", "e-commerce",
  "telecommunications", "media", "energy", "logistics", "hospitality",
];

function knownIn(text: string, vocabulary: string[]): string[] {
  const hay = norm(text);
  if (!hay) return [];
  return vocabulary.filter((skill) => hay.includes(norm(skill)));
}

function extractSkills(job: any): { required: string[]; preferred: string[]; description: string } {
  let required = asList(pickValue(job, [
    "requiredSkills", "requirements", "mustHave", "mustHaveSkills", "required",
  ]));
  let preferred = asList(pickValue(job, [
    "preferredSkills", "niceToHave", "niceToHaveSkills", "goodToHave", "preferred",
  ]));
  const description = pick(job, ["description", "jobDescription", "summary", "detailsText"]);

  // Only fall back to description mining when the posting gives no explicit lists.
  if (!required.length && !preferred.length && description) {
    const found = knownIn(description, KNOWN_SKILLS).slice(0, 10);
    const isExplicit = /require|must have|essential|mandatory|minimum|you have/i.test(description);
    required = isExplicit ? found : [];
    preferred = isExplicit ? [] : found;
  }
  return { required: dedupe(required), preferred: dedupe(preferred), description };
}

function profileSkills(profile: any): string[] {
  const raw = Array.isArray(profile?.skills) ? profile.skills : [];
  const names: string[] = [];
  for (const s of raw) {
    if (typeof s === "string") names.push(s);
    else if (s && typeof s === "object") {
      const name = str((s as any).name ?? (s as any).skill ?? (s as any).title);
      if (name) names.push(name);
    }
  }
  return dedupe(names);
}

function parseYearMonth(value: string): Date | null {
  const s = str(value);
  const ym = s.match(/(\d{4})-(\d{1,2})/);
  if (ym) return new Date(parseInt(ym[1], 10), parseInt(ym[2], 10) - 1, 1);
  const y = s.match(/\b(?:19|20)\d{2}\b/);
  if (y) return new Date(parseInt(y[0], 10), 0, 1);
  return null;
}

function profileYears(profile: any): number | null {
  const exps = Array.isArray(profile?.experience) ? profile.experience : [];
  let months = 0;
  let found = false;
  const now = new Date();
  for (const e of exps) {
    if (!e || typeof e !== "object") continue;
    const start = parseYearMonth(str((e as any).startDate));
    const endRaw = str((e as any).endDate);
    const end = (e as any).isCurrent === true || /present|current/i.test(endRaw)
      ? now
      : parseYearMonth(endRaw);
    if (start && end) {
      months += Math.max(0, (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth()));
      found = true;
    }
  }
  if (!found) {
    const explicit = Number(profile?.totalExperience ?? profile?.yearsOfExperience);
    if (Number.isFinite(explicit) && explicit >= 0) return explicit;
    return null;
  }
  return Math.round(months / 12);
}

function requiredYears(job: any, description: string): number | null {
  const raw = [
    pick(job, ["experience", "experienceRequired", "requiredExperience", "minExperience", "yearsOfExperience"]),
    description,
  ].join(" ");
  const m = raw.match(/(\d{1,2})\s*\+?\s*(?:-|to)?\s*\d{0,2}\s*(?:years?|yrs?)/i);
  return m ? parseInt(m[1], 10) : null;
}

function parseNumber(v: any): number | null {
  if (v == null || v === "") return null;
  const n = Number(String(v).replace(/,/g, "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n : null;
}

function parseMoney(value: any): { min: number; max: number } | null {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const lo = parseNumber(value.min ?? value.minimum ?? value.from);
    const hi = parseNumber(value.max ?? value.maximum ?? value.to);
    if (lo != null || hi != null) return { min: lo ?? hi ?? 0, max: hi ?? lo ?? 0 };
  }
  const s = str(value);
  if (!s) return null;
  const nums = (s.replace(/,/g, "").match(/\d+(?:\.\d+)?/g) || []).map(Number);
  if (!nums.length) return null;
  const factor = /\blpa\b|lakh|lahk/i.test(s) ? 100000 : /\bk\b|thousand/i.test(s) ? 1000 : 1;
  const scaled = nums.map((n) => n * factor);
  return { min: Math.min(...scaled), max: Math.max(...scaled) };
}

const LEVEL_RANK: Record<string, number> = {
  intern: 0, entry: 1, associate: 1, junior: 1, mid: 2, senior: 3, sr: 3,
  lead: 4, staff: 4, manager: 4, principal: 5, director: 6, head: 6, vp: 7,
};
const LEVEL_RE = /\b(intern|entry|associate|junior|mid|senior|sr|lead|staff|manager|principal|director|head|vp)\b/i;

function levelOf(text: string): string | null {
  const m = str(text).match(LEVEL_RE);
  return m ? m[1].toLowerCase() : null;
}

const TECH_CATEGORIES = new Set(["technical", "tools", "frameworks", "databases", "cloud", "languages"]);
function isTechnicalSkill(name: string, category: string): boolean {
  if (TECH_CATEGORIES.has(norm(category))) return true;
  return knownIn(name, KNOWN_SKILLS).length > 0;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** Clamp every weight to 0..1 and renormalize so the map sums to 1. */
export function normalizeWeights(w?: Partial<ScoringWeights> | null): ScoringWeights {
  if (!w || typeof w !== "object") return { ...DEFAULT_WEIGHTS };
  const out = {} as ScoringWeights;
  let sum = 0;
  for (const key of FACTOR_KEYS) {
    const raw = Number((w as any)[key]);
    const value = Number.isFinite(raw) ? Math.min(1, Math.max(0, raw)) : 0;
    out[key] = value;
    sum += value;
  }
  if (sum <= 0) return { ...DEFAULT_WEIGHTS };
  for (const key of FACTOR_KEYS) out[key] = out[key] / sum;
  // Correct floating-point drift on the final key so the sum is exactly 1.
  const total = FACTOR_KEYS.reduce((acc, key) => acc + out[key], 0);
  if (total !== 1) out[FACTOR_KEYS[FACTOR_KEYS.length - 1]] += 1 - total;
  return out;
}

export function scoreJob(
  job: JobLike,
  profile: ProfileLike,
  weights: ScoringWeights | Partial<ScoringWeights> = DEFAULT_WEIGHTS
): MatchResult {
  const j = job && typeof job === "object" ? job : {};
  const p = profile && typeof profile === "object" ? profile : {};
  const personal = p.personal && typeof p.personal === "object" ? p.personal : {};
  const prefs = p.preferences && typeof p.preferences === "object" ? p.preferences : {};
  const w = normalizeWeights(weights);

  const { required, preferred, description } = extractSkills(j);
  const pSkills = profileSkills(p);

  const matchingSkills: string[] = [];
  const missingSkills: string[] = [];
  for (const r of required) {
    if (pSkills.some((ps) => skillEquivalent(ps, r))) matchingSkills.push(r);
    else missingSkills.push(r);
  }
  for (const s of preferred) {
    if (pSkills.some((ps) => skillEquivalent(ps, s))) matchingSkills.push(s);
  }
  const matching = dedupe(matchingSkills);
  const missing = dedupe(missingSkills);

  const experienceGaps: string[] = [];
  const scores = {} as Record<FactorKey, number>;
  const evidence = {} as Record<FactorKey, string>;

  // 1. Title ----------------------------------------------------------------
  const jobTitle = pick(j, ["title", "jobTitle", "position", "role", "designation", "job_title"]);
  const profileTitles = dedupe([
    str(personal.headline),
    ...asList(pickValue(prefs, ["targetRoles", "targetTitles"])),
    ...(Array.isArray(p.experience) ? p.experience.map((e: any) => str(e?.title)) : []),
  ]);
  if (!jobTitle || !profileTitles.length) {
    scores.title = 50;
    evidence.title = `no data: job title ${jobTitle ? `"${jobTitle}"` : "not provided"} and profile titles ${profileTitles.length ? "provided" : "not provided"}; scored neutral 50.`;
  } else {
    let best = 0;
    for (const pt of profileTitles) {
      const a = norm(jobTitle);
      const b = norm(pt);
      const value = a === b || a.includes(b) || b.includes(a)
        ? 1
        : overlap(tokens(jobTitle), tokens(pt));
      best = Math.max(best, value);
    }
    scores.title = score100(20 + 80 * best);
    evidence.title = `Job title "${jobTitle}" compared with profile title(s) ${profileTitles.slice(0, 3).map((t: string) => `"${t}"`).join(", ")}; token overlap ${Math.round(best * 100)}%.`;
  }

  // 2. Required skills ------------------------------------------------------
  if (!required.length || !pSkills.length) {
    scores.requiredSkills = 50;
    evidence.requiredSkills = `no data: job required skills ${required.length ? `(${required.join(", ")})` : "not listed"} and profile skills ${pSkills.length ? `(${pSkills.slice(0, 6).join(", ")})` : "not listed"}; scored neutral 50.`;
  } else {
    const hit = required.filter((r) => pSkills.some((ps) => skillEquivalent(ps, r)));
    scores.requiredSkills = score100((100 * hit.length) / required.length);
    evidence.requiredSkills = `Required skills from job: ${required.join(", ")}. Matched in profile: ${hit.length ? hit.join(", ") : "none"} (${hit.length}/${required.length}).`;
  }

  // 3. Preferred skills -----------------------------------------------------
  if (!preferred.length || !pSkills.length) {
    scores.preferredSkills = 50;
    evidence.preferredSkills = `no data: job preferred skills ${preferred.length ? `(${preferred.join(", ")})` : "not listed"} and profile skills ${pSkills.length ? "listed" : "not listed"}; scored neutral 50.`;
  } else {
    const hit = preferred.filter((s) => pSkills.some((ps) => skillEquivalent(ps, s)));
    scores.preferredSkills = score100((100 * hit.length) / preferred.length);
    evidence.preferredSkills = `Preferred skills from job: ${preferred.join(", ")}. Present in profile: ${hit.length ? hit.join(", ") : "none"} (${hit.length}/${preferred.length}).`;
  }

  // 4. Experience -----------------------------------------------------------
  const needYears = requiredYears(j, description);
  const haveYears = profileYears(p);
  if (needYears == null || haveYears == null) {
    scores.experience = 50;
    evidence.experience = `no data: explicit job requirement ${needYears == null ? "not stated" : `${needYears} years`}, profile experience ${haveYears == null ? "not dated" : `${haveYears} years`}; scored neutral 50.`;
  } else {
    scores.experience = haveYears >= needYears ? 100 : score100((100 * haveYears) / needYears);
    evidence.experience = `Job explicitly requires ${needYears} year(s); profile experience records ${haveYears} year(s).`;
  }
  if (needYears != null) {
    if (haveYears == null) {
      experienceGaps.push(`Job explicitly requires ${needYears} year(s); profile has no dated experience to verify.`);
    } else if (haveYears < needYears) {
      experienceGaps.push(`Job requires ${needYears} year(s), profile indicates ${haveYears} year(s): gap of ${needYears - haveYears} year(s).`);
    }
  }

  // 5. Industry -------------------------------------------------------------
  const jobIndustry = pick(j, ["industry", "industryName", "sector", "domain"]);
  const descIndustry = jobIndustry ? "" : knownIn(description, KNOWN_INDUSTRIES)[0] || "";
  const profileIndustries = dedupe([
    ...asList(pickValue(prefs, ["industries", "targetIndustries"])),
    ...(Array.isArray(p.experience) ? p.experience.map((e: any) => str(e?.industry)) : []),
  ]);
  const industryTerm = jobIndustry || descIndustry;
  if (!industryTerm || !profileIndustries.length) {
    scores.industry = 50;
    evidence.industry = `no data: job industry ${industryTerm ? `"${industryTerm}"` : "not stated"}, profile industries ${profileIndustries.length ? profileIndustries.join(", ") : "not listed"}; scored neutral 50.`;
  } else {
    const bestIndustry = Math.max(
      ...profileIndustries.map((pi) => (norm(pi) === norm(industryTerm)
        ? 1
        : containsAllTokens(industryTerm, pi) || containsAllTokens(pi, industryTerm)
          ? 1
          : overlap(tokens(industryTerm), tokens(pi))))
    );
    scores.industry = score100(20 + 80 * bestIndustry);
    evidence.industry = `Job industry "${industryTerm}" compared with profile industries ${profileIndustries.join(", ")}; best token overlap ${Math.round(bestIndustry * 100)}%.`;
  }

  // 6. Education ------------------------------------------------------------
  const jobEducation = pick(j, ["education", "educationRequired", "qualification", "degree"]);
  const eduFromDescription = jobEducation
    ? ""
    : (description.match(/\b(?:b\.?\s?tech|bachelor(?:'s)?|master(?:'s)?|m\.?\s?tech|mba|b\.?\s?sc|m\.?\s?sc|phd|doctorate|associate degree|degree)\b/i) || [])[0] || "";
  const requiredEducation = jobEducation || eduFromDescription;
  const profileEducation = dedupe(
    (Array.isArray(p.education) ? p.education : []).map((e: any) =>
      `${str(e?.degree)} ${str(e?.field)} ${str(e?.institution)}`.trim()
    )
  );
  if (!requiredEducation || !profileEducation.length) {
    scores.education = 50;
    evidence.education = `no data: job education requirement ${requiredEducation ? `"${requiredEducation}"` : "not stated"}, profile education ${profileEducation.length ? profileEducation.join("; ") : "not listed"}; scored neutral 50.`;
  } else {
    const hit = profileEducation.some((pe) =>
      containsAllTokens(requiredEducation, pe) || norm(requiredEducation).includes(norm(pe))
    );
    scores.education = hit ? 100 : 25;
    evidence.education = `Job education requirement "${requiredEducation}" compared with profile education ${profileEducation.join("; ")}; ${hit ? "degree terms present" : "degree terms not present"}.`;
  }

  // 7. Location -------------------------------------------------------------
  const jobLocation = pick(j, ["location", "jobLocation", "city", "workplace", "workMode"]);
  const profileLocation = str(personal.location);
  const targetLocations = asList(pickValue(prefs, ["targetLocations"]));
  const relocate = personal.willingToRelocate === true || personal.willingToRelocate === "true" || p.willingToRelocate === true;
  const remotePreference = norm(str(prefs.remotePreference ?? personal.remotePreference ?? "any"));
  if (!jobLocation) {
    scores.location = 50;
    evidence.location = `no data: job location not stated, profile location ${profileLocation || "not stated"}; scored neutral 50.`;
  } else {
    const jl = norm(jobLocation);
    const pl = norm(profileLocation);
    const exact = (pl && (pl.includes(jl) || jl.includes(pl)))
      || targetLocations.some((t) => norm(t) === jl);
    const partial = overlap(tokens(jobLocation), tokens([profileLocation, ...targetLocations].join(" "))) > 0;
    if (/remote/i.test(jobLocation) && /remote|any/.test(remotePreference)) {
      scores.location = 100;
      evidence.location = `Job location "${jobLocation}" is remote and profile remote preference is "${remotePreference}".`;
    } else if (exact) {
      scores.location = 100;
      evidence.location = `Job location "${jobLocation}" matches profile location "${profileLocation}" or target locations ${targetLocations.join(", ") || "none"}.`;
    } else if (partial) {
      scores.location = 80;
      evidence.location = `Job location "${jobLocation}" partially overlaps profile location "${profileLocation}" or target locations ${targetLocations.join(", ") || "none"}.`;
    } else if (relocate) {
      scores.location = 75;
      evidence.location = `Job location "${jobLocation}" differs from profile location "${profileLocation}", but profile marks willingToRelocate as true.`;
    } else {
      scores.location = 30;
      evidence.location = `Job location "${jobLocation}" differs from profile location "${profileLocation}" and target locations ${targetLocations.join(", ") || "none"}; no relocation flag on profile.`;
    }
  }

  // 8. Salary ---------------------------------------------------------------
  const jobSalaryText = pick(j, ["salary", "salaryRange", "compensation", "payRange", "ctc"]);
  const profileSalaryText = pick(personal, ["expectedSalary"]) || str(pickValue(prefs, ["minSalary"]));
  const jobMoney = parseMoney(pickValue(j, ["salary", "salaryRange", "compensation", "payRange", "ctc"]));
  const profileMoney = parseMoney(pickValue(personal, ["expectedSalary"])) || parseMoney(pickValue(prefs, ["minSalary"]));
  if (!jobMoney || !profileMoney) {
    scores.salary = 50;
    evidence.salary = `no data: job salary ${jobSalaryText || "not stated"}, profile expected salary ${profileSalaryText || "not stated"}; scored neutral 50.`;
  } else if (jobMoney.min >= profileMoney.min) {
    scores.salary = 100;
    evidence.salary = `Job pay "${jobSalaryText}" meets or exceeds profile expectation "${profileSalaryText}".`;
  } else if (jobMoney.max < profileMoney.min) {
    scores.salary = 20;
    evidence.salary = `Job pay "${jobSalaryText}" is below profile expectation "${profileSalaryText}".`;
  } else {
    scores.salary = 60;
    evidence.salary = `Job pay range "${jobSalaryText}" partially overlaps profile expectation "${profileSalaryText}".`;
  }

  // 9. Seniority ------------------------------------------------------------
  const jobLevel = levelOf(`${jobTitle} ${pick(j, ["experience", "seniority", "level"])}`)
    || levelOf(description.slice(0, 300));
  const profileLevelTitles = dedupe([
    str(personal.headline),
    ...(Array.isArray(p.experience) ? p.experience.map((e: any) => str(e?.title)) : []),
  ]).join(" ");
  const profileLevel = levelOf(profileLevelTitles);
  if (!jobLevel || !profileLevel) {
    scores.seniority = 50;
    evidence.seniority = `no data: job seniority ${jobLevel || "not stated"}, profile seniority ${profileLevel || "not stated"}; scored neutral 50.`;
  } else {
    const diff = Math.abs((LEVEL_RANK[jobLevel] ?? 2) - (LEVEL_RANK[profileLevel] ?? 2));
    scores.seniority = score100(100 - 25 * diff);
    evidence.seniority = `Job level "${jobLevel}" (from title/description) vs profile level "${profileLevel}" (from headline/experience); level distance ${diff}.`;
  }

  // 10. Technical depth -----------------------------------------------------
  const technicalRequired = required.filter((r) => {
    const entry = (Array.isArray(p.skills) ? p.skills : []).find((s: any) => skillEquivalent(str(s?.name), r));
    return isTechnicalSkill(r, str(entry?.category));
  });
  if (!technicalRequired.length || !pSkills.length) {
    scores.technical = 50;
    evidence.technical = `no data: job lists ${technicalRequired.length ? `technical requirement ${technicalRequired.join(", ")}` : "no categorized technical requirement"}, profile skills ${pSkills.length ? "listed" : "not listed"}; scored neutral 50.`;
  } else {
    const hit = technicalRequired.filter((r) => pSkills.some((ps) => skillEquivalent(ps, r)));
    scores.technical = score100((100 * hit.length) / technicalRequired.length);
    evidence.technical = `Technical requirements from job: ${technicalRequired.join(", ")}. Evidenced in profile: ${hit.length ? hit.join(", ") : "none"} (${hit.length}/${technicalRequired.length}).`;
  }

  // 11. Leadership ----------------------------------------------------------
  const leadershipText = `${jobTitle} ${description} ${required.join(" ")} ${preferred.join(" ")}`;
  const jobWantsLeadership = /\b(lead|leading|led|mentor|mentoring|supervise|manage a team|team lead|people manager|director|head of)\b/i.test(leadershipText);
  const leadershipEvidence: string[] = [];
  for (const e of (Array.isArray(p.experience) ? p.experience : [])) {
    const title = str((e as any)?.title);
    if (/\b(lead|led|manager|head|director|mentor)\b/i.test(title)) leadershipEvidence.push(`role "${title}"`);
  }
  for (const a of (Array.isArray(p.achievements) ? p.achievements : [])) {
    const title = str((a as any)?.title);
    if (/\b(led|mentored|managed team)\b/i.test(`${title} ${str((a as any)?.description)}`)) {
      leadershipEvidence.push(`achievement "${title}"`);
    }
  }
  if (pSkills.some((s) => /leadership/i.test(s))) leadershipEvidence.push("skill \"Leadership\"");
  if (jobWantsLeadership && leadershipEvidence.length) {
    scores.leadership = 100;
  } else if (jobWantsLeadership) {
    scores.leadership = 25;
  } else if (leadershipEvidence.length) {
    scores.leadership = 85;
  } else {
    scores.leadership = 50;
  }
  evidence.leadership = jobWantsLeadership
    ? `Job title/description/requirements mention leadership; profile evidence: ${leadershipEvidence.join(", ") || "none found"}.`
    : leadershipEvidence.length
      ? `Job states no leadership requirement; profile evidence: ${leadershipEvidence.join(", ")}.`
      : "no data: job states no leadership requirement and profile lists no leadership evidence; scored neutral 50.";

  // 12. Resume keywords -----------------------------------------------------
  const resumes = (Array.isArray(p.resumes) ? p.resumes : []).filter((r: any) => r && typeof r === "object");
  const resumeRelevance = (r: any): number => {
    let n = 0;
    const rt = str(r.jobContext?.title ?? r.title);
    const rc = str(r.jobContext?.company ?? r.company);
    if (rt && jobTitle && (norm(rt).includes(norm(jobTitle)) || norm(jobTitle).includes(norm(rt)))) n += 3;
    if (rc && str(j.company) && norm(rc) === norm(str(j.company))) n += 2;
    if (r.isMaster === true) n += 1;
    return n;
  };
  let bestResume: any = null;
  let bestRelevance = -1;
  for (const r of resumes) {
    const relevance = resumeRelevance(r);
    if (relevance > bestRelevance) {
      bestRelevance = relevance;
      bestResume = r;
    }
  }
  const recommendedResumeVersion = bestResume
    ? str(bestResume.title) || str(bestResume.fileName) || str(bestResume.id) || null
    : null;
  if (!bestResume) {
    scores.resumeKeywords = 50;
    evidence.resumeKeywords = "no data: profile lists no resume versions with ATS or keyword metadata; scored neutral 50.";
  } else {
    const resumeTitle = str(bestResume.title) || str(bestResume.id);
    const ats = Number(bestResume.atsScore);
    if (Number.isFinite(ats) && bestResume.atsScore != null) {
      scores.resumeKeywords = score100(ats);
      evidence.resumeKeywords = `Resume "${resumeTitle}" reports ATS score ${ats}.`;
    } else if (Array.isArray(bestResume.missingKeywords) && required.length) {
      const missingKeywords = dedupe(bestResume.missingKeywords.map((k: any) => str(k)));
      const hitRequired = required.filter((r) => missingKeywords.some((mk) => skillEquivalent(mk, r))).length;
      scores.resumeKeywords = score100(100 - (100 * hitRequired) / required.length);
      evidence.resumeKeywords = `Resume "${resumeTitle}" lists missing keywords ${missingKeywords.join(", ") || "none"}; ${hitRequired} of ${required.length} job required skills are missing.`;
    } else {
      scores.resumeKeywords = 50;
      evidence.resumeKeywords = `no data: resume "${resumeTitle}" has no ATS score or keyword metadata to compare with job requirements; scored neutral 50.`;
    }
  }

  // Aggregate ---------------------------------------------------------------
  const factors: FactorScore[] = FACTOR_KEYS.map((key) => ({
    factor: key,
    label: FACTOR_LABELS[key],
    score: scores[key],
    weight: w[key],
    weighted: round2(scores[key] * w[key]),
    evidence: evidence[key],
  }));
  const finalScore = score100(factors.reduce((sum, f) => sum + f.weighted, 0));
  const category: MatchCategory = finalScore >= 85
    ? "excellent"
    : finalScore >= 70
      ? "strong"
      : finalScore >= 55
        ? "possible"
        : "low";

  const reasonsToApply: string[] = [];
  const reasonsToAvoid: string[] = [];
  for (const f of factors) {
    if (f.weight <= 0) continue;
    if (f.score >= 80) reasonsToApply.push(`${f.label}: ${f.evidence}`);
    else if (f.score <= 40) reasonsToAvoid.push(`${f.label}: ${f.evidence}`);
  }

  const hasSkillData = required.length > 0 || preferred.length > 0 || pSkills.length > 0;
  const directApply = j.directCompanyApply === true || j.directApply === true
    || j.directCompanyApply === "true" || j.directApply === "true";
  let applicationDifficulty: MatchResult["applicationDifficulty"] = "unknown";
  if (hasSkillData) {
    if (missing.length <= 2 && directApply) applicationDifficulty = "easy";
    else if (missing.length <= 4) applicationDifficulty = "moderate";
    else applicationDifficulty = "hard";
  }

  const explain = (): string => {
    const top = [...factors].sort((a, b) => b.weighted - a.weighted)[0];
    return [
      `Job match: ${finalScore}/100 (${category})`,
      ...factors.map((f) =>
        `- ${f.label}: ${f.score}/100 x ${f.weight.toFixed(2)} = ${f.weighted.toFixed(2)} — ${f.evidence}`
      ),
      `Top factor: ${top.label} (weight ${top.weight.toFixed(2)}, ${top.weighted.toFixed(2)} points)`,
      `Matching skills: ${matching.join(", ") || "none"}`,
      `Missing skills: ${missing.join(", ") || "none"}`,
    ].join("\n");
  };

  return {
    score: finalScore,
    category,
    factors,
    matchingSkills: matching,
    missingSkills: missing,
    experienceGaps,
    reasonsToApply,
    reasonsToAvoid,
    recommendedResumeVersion,
    applicationDifficulty,
    explain,
  };
}

/** Score every job and return a new array sorted by descending match score. */
export function rankJobs<T extends JobLike>(
  jobs: T[],
  profile: ProfileLike,
  weights: ScoringWeights | Partial<ScoringWeights> = DEFAULT_WEIGHTS
): { job: T; match: MatchResult }[] {
  const list = Array.isArray(jobs) ? [...jobs] : [];
  const w = normalizeWeights(weights);
  return list
    .map((job) => ({ job, match: scoreJob(job, profile, w) }))
    .sort((a, b) => b.match.score - a.match.score);
}
