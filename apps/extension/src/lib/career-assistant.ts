/**
 * Career assistant for AI JobPilot Pro 2.0.
 *
 * Design rules:
 *  - Intent parsing is deterministic keyword matching; no AI call.
 *  - Answers are built ONLY from the data passed in ctx. Nothing is invented.
 *  - AI, when supplied, is used only to reword an already-grounded answer.
 *  - No credentials, contact details or tokens are ever put in a model prompt.
 */
import type { AssistantIntent, DiscoveredJob, MatchResult } from "./v2-contracts";
import { generateQuestions, learningPlan } from "./interview-prep";

export const GROUNDING_MARKER = "Grounded in your local data";

export const SUPPORTED_INTENTS = [
  "find_jobs",
  "apply_today",
  "companies_hiring",
  "higher_salary",
  "compare_jobs",
  "explain_match",
  "missing_skills",
  "improve_resume",
  "interview_prep",
  "generate_questions",
  "learning_plan",
  "analyze_performance",
  "help",
] as const;

export interface CareerContext {
  jobs: DiscoveredJob[];
  profile: any;
  matches?: Record<string, MatchResult>;
  analytics?: any;
  apps?: any[];
}

/** Minimal shape for the optional wording-only generator. */
export type AIGenerator = (system: string, user: string) => any | Promise<any>;

interface Rule {
  intent: string;
  patterns: RegExp[];
}

// Order matters: on an equal score the earlier, more specific rule wins.
const RULES: Rule[] = [
  { intent: "compare_jobs", patterns: [/\bcompare\b/, /\bversus\b/, /\bvs\.?\b/, /\bdifference between\b/, /\bwhich (?:job|offer|one) is better\b/, /\btrade[- ]?offs?\b/] },
  { intent: "apply_today", patterns: [/\bapply today\b/, /\bapply now\b/, /\bstart applying\b/, /\bready to apply\b/, /\bapply to (?:all|these|the|my)\b/, /\bapply\b.*\btoday\b/] },
  { intent: "companies_hiring", patterns: [/\bcompanies\b[^.]{0,40}\bhiring\b/, /\bwhich companies\b/, /\bwho(?:'s| is| are)?\s+hiring\b/, /\bcompanies\b[^.]{0,40}\bopenings?\b/, /\bemployers?\b[^.]{0,30}\bhiring\b/] },
  { intent: "higher_salary", patterns: [/\bhigher (?:salary|pay|package|ctc)\b/, /\bbetter (?:salary|pay|package|ctc)\b/, /\bhigh[- ]paying\b/, /\bincrease (?:my )?(?:salary|pay)\b/, /\bnegotiat(?:e|ing)\b[^.]{0,30}\b(?:salary|pay|package)\b/, /\bsalar(?:y|ies)\b[^.]{0,30}\b(?:above|over|more than|greater than)\b/, /\bmaximi[sz]e\b[^.]{0,20}\bpay\b/] },
  { intent: "explain_match", patterns: [/\bexplain\b[^.]{0,40}\bmatch\b/, /\bmatch (?:score|reason|explanation)\b/, /\bwhy (?:is|am|this|this job)\b[^.]{0,20}\bmatch\b/, /\bhow (?:well|good)\b[^.]{0,30}\bmatch\b/, /\bexplain\b[^.]{0,30}\bscore\b/] },
  { intent: "missing_skills", patterns: [/\bmissing skills?\b/, /\bskill gaps?\b/, /\bgaps?\s+in\b[^.]{0,20}\bskills?\b/, /\bwhat skills?\b[^.]{0,25}\b(?:missing|lack)\b/, /\bwhich skills?\b[^.]{0,25}\b(?:missing|lack)\b/] },
  { intent: "improve_resume", patterns: [/\bimprove\b[^.]{0,30}\bresume\b/, /\bresume\b[^.]{0,30}\b(?:feedback|tips|review|optimize|optimise|improve)\b/, /\boptimize (?:my )?resume\b/, /\bats score\b/, /\btailor\b[^.]{0,20}\bresume\b/] },
  { intent: "generate_questions", patterns: [/\bgenerate\b[^.]{0,30}\bquestions?\b/, /\bsample questions?\b/, /\bquestions?\s+(?:to ask|for me|about|list)\b/, /\bquestion list\b/, /\bmock questions?\b/] },
  { intent: "interview_prep", patterns: [/\binterview\b/, /\bprepare (?:me )?for\b/, /\bmock (?:round|screen)\b/, /\bscreening round\b/, /\binterview checklist\b/] },
  { intent: "learning_plan", patterns: [/\blearning plan\b/, /\bstudy plan\b/, /\broadmap\b/, /\bhow (?:should|do|can) i learn\b/, /\bplan\b[^.]{0,20}\blearn\b/, /\bweeks?\b[^.]{0,20}\blearn\b/] },
  { intent: "analyze_performance", patterns: [/\banaly[sz]e\b[^.]{0,30}\bperformance\b/, /\bperformance\b/, /\bapplication stats?\b/, /\bhow am i doing\b/, /\bresponse rate\b/, /\bsuccess rate\b/, /\banalytics\b/] },
  { intent: "find_jobs", patterns: [/\bfind (?:me )?jobs?\b/, /\bshow (?:me )?jobs?\b/, /\bsearch (?:for )?jobs?\b/, /\bjob suggestions?\b/, /\bopenings?\b/, /\blook(?:ing)? for jobs?\b/] },
  { intent: "help", patterns: [/\bhelp\b/, /\bwhat can you do\b/, /\bcapabilities\b/, /\bcommands\b/, /\boptions\b/] },
];

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, Math.round(n * 100) / 100));
}

function tidy(value: string): string {
  return value
    .replace(/^[\s,;:.!?]+|[\s,;:.!?]+$/g, "")
    .replace(/\s+(?:with|at|in|for|that|which|who|and|or|to|having|near|under|above|over|below|from|on|this|today|now|please|me|my|is|are|was|were)$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extractParams(text: string): Record<string, string> {
  const params: Record<string, string> = {};
  const pick = (re: RegExp, key: string) => {
    const m = text.match(re);
    if (m && m[1]) {
      const value = tidy(m[1]);
      if (value) params[key] = value;
    }
  };

  pick(/\b(?:for|as an?|role|position|title|target(?:ing)?)\s+(?:a\s+|an\s+|the\s+)?([a-z0-9][a-z0-9 +.#/-]{1,50})/i, "role");
  pick(/\b(?:at|from|company)\s+([a-z0-9][a-z0-9&.\-]*(?:\s+[a-z0-9&.\-]+){0,2})/i, "company");
  pick(/\b(?:job\s*id|jobid|id)\s*[:=#-]?\s*([a-z0-9_-]{3,64})/i, "jobId");
  pick(/\b(?:skills?|learn|topic)\s+(?:about\s+)?([a-z0-9][a-z0-9 ,+#./-]{1,60})/i, "skill");
  pick(/\b(?:salary|pay|package|ctc)\s+(?:of\s+|above\s+|over\s+)?(?:₹|rs\.?|inr|\$)?\s*([\d,.]+(?:\s*(?:lpa|lakh|crore|k|cr))?)/i, "salary");
  pick(/\b(\d{1,2})\s*weeks?\b/i, "weeks");
  pick(/\b(\d{1,2})\s*questions?\b/i, "count");

  if (!params.jobId) {
    const bracket = text.match(/\[([a-z0-9_-]{3,64})\]/i);
    if (bracket) params.jobId = bracket[1];
  }
  return params;
}

/** Deterministic intent classifier. No AI call, no I/O. */
export function parseIntent(text: string): AssistantIntent {
  const raw = asText(text).trim();
  const lower = raw.toLowerCase();
  let bestIntent = "help";
  let bestHits = 0;
  let bestScore = 0;

  for (const rule of RULES) {
    let hits = 0;
    for (const pattern of rule.patterns) {
      if (pattern.test(lower)) hits++;
    }
    if (!hits) continue;
    const score = hits;
    if (score > bestScore) {
      bestScore = score;
      bestHits = hits;
      bestIntent = rule.intent;
    }
  }

  const confidence = bestScore === 0
    ? 0.3
    : clamp01(0.6 + 0.12 * bestHits + (bestScore >= 3 ? 0.1 : 0));

  return {
    intent: bestIntent,
    confidence,
    params: extractParams(raw),
    grounded: true,
  };
}

function asText(value: any): string {
  return typeof value === "string" ? value : value == null ? "" : String(value);
}

function profileTitle(profile: any): string {
  return asText(profile?.personal?.headline).trim()
    || asText(profile?.headline).trim()
    || asText(profile?.preferences?.targetRoles?.[0]).trim()
    || asText(profile?.experience?.[0]?.title).trim();
}

function profileSkills(profile: any): string[] {
  const raw = profile?.skills;
  let entries: any[] = [];
  if (Array.isArray(raw)) entries = raw;
  else if (raw && typeof raw === "object") entries = Object.values(raw);
  else if (typeof raw === "string") entries = raw.split(/[,;]/);
  else if (typeof profile?.technicalSkills === "string") entries = profile.technicalSkills.split(/[,;]/);
  return entries
    .map((s: any) => asText(typeof s === "string" ? s : s?.name ?? s?.skill ?? "").trim())
    .filter((s) => s.length >= 2);
}

const STOP_TOKENS = new Set(["and", "the", "for", "with", "from", "this", "that", "into", "your", "you", "are", "was", "were", "will", "have", "has", "had", "not", "but", "all", "any", "senior", "junior", "lead"]);

function tokens(value: string): string[] {
  return asText(value)
    .toLowerCase()
    .split(/[^a-z0-9+#.]+/)
    .filter((t) => t.length >= 3 && !STOP_TOKENS.has(t));
}

function isRelevant(job: DiscoveredJob, profile: any): boolean {
  const titleTokens = tokens(profileTitle(profile));
  const skills = profileSkills(profile).map((s) => s.toLowerCase());
  const haystack = `${asText(job?.title)} ${asText(job?.description)}`.toLowerCase();
  const titleHit = titleTokens.some((t) => haystack.includes(t));
  const skillHit = skills.some((s) => haystack.includes(s));
  return titleHit || skillHit;
}

function matchScore(match: MatchResult | undefined): number | undefined {
  const score = match?.score;
  return typeof score === "number" && Number.isFinite(score) ? score : undefined;
}

function rankedJobs(ctx: CareerContext, filter: boolean): DiscoveredJob[] {
  const jobs = Array.isArray(ctx?.jobs) ? ctx.jobs.slice() : [];
  const title = profileTitle(ctx?.profile);
  const skills = profileSkills(ctx?.profile);
  const usable = filter && (title || skills.length);
  const selected = usable ? jobs.filter((j) => isRelevant(j, ctx?.profile)) : jobs;
  selected.sort((a, b) => {
    const sa = matchScore(ctx?.matches?.[a?.id]);
    const sb = matchScore(ctx?.matches?.[b?.id]);
    if (sa === undefined && sb === undefined) return 0;
    if (sa === undefined) return 1;
    if (sb === undefined) return -1;
    return sb - sa;
  });
  return selected;
}

function renderJob(job: DiscoveredJob, score?: number, applyMode = false): string {
  const lines: string[] = [];
  const where = job?.location ? ` (${job.location})` : "";
  const scored = score !== undefined ? ` — match score ${Math.round(score)}/100` : "";
  lines.push(`- ${asText(job?.title) || "Untitled role"} — ${asText(job?.company) || "company not recorded"}${where}${scored}`);
  if (asText(job?.salary)) lines.push(`  Salary as recorded: ${job.salary}`);
  if (applyMode && asText(job?.deadline)) lines.push(`  Deadline as recorded: ${job.deadline}`);
  if (applyMode) lines.push(`  Direct company apply recorded as: ${job?.directCompanyApply ? "yes" : "no"}`);
  if (asText(job?.url)) lines.push(`  Source URL: ${job.url}`);
  return lines.join("\n");
}

function missingText(items: string[]): string {
  return `I cannot answer this from local data yet. Missing: ${items.join(", ")}. Add that data locally and ask again.`;
}

function collectMissingSkills(matches?: Record<string, MatchResult>): Map<string, string[]> {
  const map = new Map<string, string[]>();
  if (!matches) return map;
  for (const [id, match] of Object.entries(matches)) {
    if (!Array.isArray(match?.missingSkills)) continue;
    for (const skill of match.missingSkills) {
      const key = asText(skill).trim();
      if (!key) continue;
      const list = map.get(key) || [];
      list.push(id);
      map.set(key, list);
    }
  }
  return map;
}

function selectJob(ctx: CareerContext, params: Record<string, string>): DiscoveredJob | null {
  const jobs = Array.isArray(ctx?.jobs) ? ctx.jobs : [];
  if (!jobs.length) return null;
  const byId = params.jobId && jobs.find((j) => j?.id === params.jobId);
  if (byId) return byId;
  const company = (params.company || "").toLowerCase();
  if (company) {
    const hit = jobs.find((j) => asText(j?.company).toLowerCase().includes(company));
    if (hit) return hit;
  }
  const role = (params.role || "").toLowerCase();
  if (role) {
    const hit = jobs.find((j) => asText(j?.title).toLowerCase().includes(role));
    if (hit) return hit;
  }
  return rankedJobs(ctx, false)[0] || null;
}

function findJobsAnswer(ctx: CareerContext, applyMode: boolean): string {
  const jobs = Array.isArray(ctx?.jobs) ? ctx.jobs : [];
  const title = profileTitle(ctx?.profile);
  const skills = profileSkills(ctx?.profile);
  if (!jobs.length) return missingText(["discovered jobs"]);

  const pool = applyMode ? jobs.filter((j) => !j?.expired) : jobs;
  if (!pool.length) return "All locally discovered jobs are marked expired, so there is nothing to apply to today.";

  const ranked = rankedJobs({ ...ctx, jobs: pool }, true);
  const lines: string[] = [];
  const filterNote = title || skills.length
    ? `Filtered against your profile title (${title || "not recorded"}) and skills (${skills.length ? skills.join(", ") : "none recorded"}).`
    : "No profile title or skills are recorded, so no relevance filter could be applied.";
  lines.push(filterNote);

  if (!ranked.length) {
    lines.push("No local jobs matched that profile criteria.");
    lines.push(`Local jobs on file (not matched): ${pool.slice(0, 8).map((j) => `${asText(j?.title) || "Untitled"} at ${asText(j?.company) || "unknown company"}`).join("; ") || "none"}.`);
    return lines.join("\n");
  }

  lines.push(`${ranked.length} job${ranked.length === 1 ? "" : "s"} to ${applyMode ? "prioritise for applications" : "review"} (${ctx?.matches ? "ranked by recorded match score" : "no match scores recorded, order unchanged"}):`);
  for (const job of ranked) {
    lines.push(renderJob(job, matchScore(ctx?.matches?.[job?.id]), applyMode));
  }
  if (applyMode) lines.push("This answer lists jobs only; it does not submit any application.");
  return lines.join("\n");
}

function companiesAnswer(ctx: CareerContext): string {
  const jobs = Array.isArray(ctx?.jobs) ? ctx.jobs : [];
  if (!jobs.length) return missingText(["discovered jobs"]);
  const relevant = rankedJobs(ctx, true);
  const byCompany = new Map<string, DiscoveredJob[]>();
  for (const job of relevant) {
    const name = asText(job?.company) || "company not recorded";
    const list = byCompany.get(name) || [];
    list.push(job);
    byCompany.set(name, list);
  }
  if (!byCompany.size) return "No local jobs matched your profile title or skills, so no hiring companies can be listed.";
  const lines = [`Companies with locally discovered roles matching your profile (${byCompany.size}):`];
  for (const [name, list] of byCompany) {
    const roles = list.map((j) => `${asText(j?.title) || "Untitled role"}${j?.location ? ` (${j.location})` : ""}`).join("; ");
    lines.push(`- ${name}: ${list.length} role${list.length === 1 ? "" : "s"} — ${roles}`);
  }
  return lines.join("\n");
}

function salaryAnswer(ctx: CareerContext): string {
  const jobs = Array.isArray(ctx?.jobs) ? ctx.jobs : [];
  if (!jobs.length) return missingText(["discovered jobs"]);
  const ranked = rankedJobs(ctx, true);
  const withSalary = ranked.filter((j) => /\d/.test(asText(j?.salary)));
  const lines: string[] = [];
  const expected = asText(ctx?.profile?.personal?.expectedSalary).trim();
  const minimum = ctx?.profile?.preferences?.minSalary;
  if (expected) lines.push(`Your recorded expected salary: ${expected}.`);
  if (typeof minimum === "number" && minimum > 0) lines.push(`Your recorded minimum salary: ${minimum}.`);

  if (!withSalary.length) {
    lines.push("No locally discovered job has salary information recorded, so higher-paying roles cannot be identified.");
    return lines.join("\n");
  }
  lines.push(`Jobs with salary recorded locally (${withSalary.length}):`);
  for (const job of withSalary) {
    const score = matchScore(ctx?.matches?.[job?.id]);
    lines.push(`- ${asText(job?.title) || "Untitled role"} at ${asText(job?.company) || "company not recorded"}: ${job.salary}${score !== undefined ? ` (match score ${Math.round(score)}/100)` : ""}`);
  }
  lines.push("Salary strings are shown exactly as recorded; no currency conversion or estimate was made.");
  return lines.join("\n");
}

function compareAnswer(ctx: CareerContext, params: Record<string, string>): string {
  const ranked = rankedJobs(ctx, false);
  if (ranked.length < 2) return missingText([`at least two discovered jobs (found ${ranked.length})`]);
  const first = selectJob(ctx, params) || ranked[0];
  const second = ranked.find((j) => j?.id !== first?.id) || ranked[1];
  const fields: [string, (j: DiscoveredJob) => string][] = [
    ["Title", (j) => asText(j?.title) || "not recorded"],
    ["Company", (j) => asText(j?.company) || "not recorded"],
    ["Location", (j) => asText(j?.location) || "not recorded"],
    ["Salary recorded", (j) => asText(j?.salary) || "not recorded"],
    ["Work mode", (j) => asText(j?.workMode) || "not recorded"],
    ["Source", (j) => asText(j?.sourceLabel || j?.source) || "not recorded"],
    ["Match score", (j) => {
      const s = matchScore(ctx?.matches?.[j?.id]);
      return s === undefined ? "not recorded" : `${Math.round(s)}/100`;
    }],
    ["Missing skills recorded", (j) => {
      const list = ctx?.matches?.[j?.id]?.missingSkills;
      return Array.isArray(list) && list.length ? list.join(", ") : "not recorded";
    }],
  ];
  const lines = [`Comparing the two locally recorded jobs: ${asText(first?.title)} at ${asText(first?.company)} vs ${asText(second?.title)} at ${asText(second?.company)}.`];
  for (const [label, get] of fields) {
    lines.push(`- ${label}: "${get(first)}" vs "${get(second)}"`);
  }
  return lines.join("\n");
}

function explainMatchAnswer(ctx: CareerContext, params: Record<string, string>): string {
  const jobs = Array.isArray(ctx?.jobs) ? ctx.jobs : [];
  if (!jobs.length) return missingText(["discovered jobs", "match results"]);
  const job = selectJob(ctx, params);
  if (!job) return missingText(["a selectable job; pass a jobId, company or role"]);
  if (!ctx?.matches) return missingText([`a match result for ${asText(job.title)}`]);
  const match = ctx.matches[job?.id];
  if (!match) return `No match result is recorded for job ${job.id} (${asText(job.title)}).`;

  const lines = [`Why ${asText(job.title)} at ${asText(job.company)} scored ${Math.round(match.score)}/100 (category: ${asText(match.category) || "unknown"}):`];
  if (Array.isArray(match.factors) && match.factors.length) {
    for (const f of match.factors) {
      lines.push(`- ${asText(f?.label || f?.factor)}: ${Math.round(f?.score ?? 0)}/100 — ${asText(f?.evidence) || "no evidence recorded"}`);
    }
  } else {
    lines.push("- No factor breakdown was recorded for this match.");
  }
  if (Array.isArray(match.matchingSkills) && match.matchingSkills.length) lines.push(`Matching skills recorded: ${match.matchingSkills.join(", ")}.`);
  if (Array.isArray(match.missingSkills) && match.missingSkills.length) lines.push(`Missing skills recorded: ${match.missingSkills.join(", ")}.`);
  if (Array.isArray(match.reasonsToApply) && match.reasonsToApply.length) lines.push(`Reasons to apply recorded: ${match.reasonsToApply.join("; ")}.`);
  if (Array.isArray(match.reasonsToAvoid) && match.reasonsToAvoid.length) lines.push(`Reasons to avoid recorded: ${match.reasonsToAvoid.join("; ")}.`);
  return lines.join("\n");
}

function missingSkillsAnswer(ctx: CareerContext): string {
  const map = collectMissingSkills(ctx?.matches);
  if (!ctx?.matches || !Object.keys(ctx.matches).length) return missingText(["match results containing missing skills"]);
  if (!map.size) return "Job matching recorded no missing skills in the available match results.";
  const lines = [`Missing skills recorded by local job matching (${map.size}):`];
  for (const [skill, ids] of map) {
    lines.push(`- ${skill} (flagged in ${ids.length} match result${ids.length === 1 ? "" : "s"}: ${ids.join(", ")})`);
  }
  return lines.join("\n");
}

function resumeAnswer(ctx: CareerContext): string {
  const resumes = Array.isArray(ctx?.profile?.resumes) ? ctx.profile.resumes : [];
  const lines: string[] = [];
  if (resumes.length) {
    lines.push(`Resumes on record (${resumes.length}):`);
    for (const r of resumes.slice(0, 10)) {
      const master = r?.isMaster ? " (master)" : "";
      const score = typeof r?.atsScore === "number" ? ` — ATS score ${r.atsScore}/100` : "";
      lines.push(`- ${asText(r?.title) || "Untitled resume"}${master}${score}`);
      if (Array.isArray(r?.missingKeywords) && r.missingKeywords.length) {
        lines.push(`  Missing keywords recorded: ${r.missingKeywords.join(", ")}`);
      }
    }
  } else {
    lines.push("No resume metadata is stored in your local profile.");
  }

  const map = collectMissingSkills(ctx?.matches);
  if (map.size) {
    lines.push(`Missing skills recorded by job matching: ${[...map.keys()].join(", ")}.`);
  } else if (ctx?.matches && Object.keys(ctx.matches).length) {
    lines.push("Local match results record no missing skills.");
  } else {
    lines.push("No match results are available to add further keywords.");
  }
  return lines.join("\n");
}

function questionsAnswer(ctx: CareerContext, params: Record<string, string>): string {
  const job = selectJob(ctx, params);
  if (!job) return missingText(["a discovered job to generate questions from"]);
  const count = Math.max(1, Math.min(20, Number(params.count) || 8));
  const questions = generateQuestions(job as any, ctx?.profile, count);
  if (!questions.length) return missingText(["job description keywords or profile skills to build questions from"]);
  const lines = [`Questions grounded in ${asText(job.title)} at ${asText(job.company)}:`];
  for (const q of questions) lines.push(`- ${q.question}\n  Why: ${q.why}`);
  return lines.join("\n");
}

function prepAnswer(ctx: CareerContext, params: Record<string, string>): string {
  const job = selectJob(ctx, params);
  if (!job) return missingText(["a discovered job to prepare for"]);
  const questions = generateQuestions(job as any, ctx?.profile, 5);
  const lines = [`Interview preparation for ${asText(job.title)} at ${asText(job.company)}, from local job and profile data:`];
  if (questions.length) {
    for (const q of questions) lines.push(`- ${q.question}\n  Why: ${q.why}`);
  } else {
    lines.push("No job description keywords or profile skills were available to build questions.");
  }
  const title = profileTitle(ctx?.profile);
  if (title) lines.push(`Your recorded profile headline is "${title}".`);
  return lines.join("\n");
}

function planAnswer(ctx: CareerContext, params: Record<string, string>): string {
  const map = collectMissingSkills(ctx?.matches);
  let skills = [...map.keys()];
  if (params.skill) skills = [params.skill, ...skills.filter((s) => s.toLowerCase() !== params.skill.toLowerCase())];
  if (!skills.length) return missingText(["missing skills from match results, or a skill named in your request"]);
  const weeks = Math.max(1, Math.min(52, Number(params.weeks) || 4));
  const plan = learningPlan(skills, weeks);
  const lines = [`Learning plan spread across ${plan.length} week${plan.length === 1 ? "" : "s"}, using only skills recorded locally:`];
  for (const week of plan) {
    lines.push(`- Week ${week.week}: ${week.focus}`);
    for (const task of week.tasks) lines.push(`  - ${task}`);
  }
  return lines.join("\n");
}

function performanceAnswer(ctx: CareerContext): string {
  const a = ctx?.analytics;
  if (a && (typeof a.totalApplications === "number" || a.byStatus)) {
    const lines = [`Application performance from local analytics:`];
    lines.push(`- Total applications: ${typeof a.totalApplications === "number" ? a.totalApplications : "not recorded"}`);
    if (a.byStatus && typeof a.byStatus === "object") {
      lines.push(`- By status: ${Object.entries(a.byStatus).map(([k, v]) => `${k}: ${v}`).join(", ") || "not recorded"}`);
    }
    if (typeof a.responseRate === "number") lines.push(`- Response rate recorded: ${a.responseRate}%`);
    if (Array.isArray(a.conversion) && a.conversion.length) {
      lines.push(`- Recorded conversions: ${a.conversion.map((c: any) => `${c.from} -> ${c.to}: ${c.rate}`).join("; ")}`);
    }
    if (Array.isArray(a.weeklyActivity) && a.weeklyActivity.length) {
      lines.push(`- Weekly activity recorded: ${a.weeklyActivity.map((w: any) => `${w.week}: ${w.applied}`).join("; ")}`);
    }
    if (Array.isArray(a.topSources) && a.topSources.length) {
      lines.push(`- Top sources recorded: ${a.topSources.map((s: any) => `${s.source}: ${s.count}`).join("; ")}`);
    }
    return lines.join("\n");
  }

  const apps = Array.isArray(ctx?.apps) ? ctx.apps : [];
  if (!apps.length) return missingText(["application analytics", "application records"]);
  const byStatus: Record<string, number> = {};
  for (const app of apps) {
    const status = asText(app?.status) || "unknown";
    byStatus[status] = (byStatus[status] || 0) + 1;
  }
  return [
    "Application performance counted from local application records:",
    `- Total applications: ${apps.length}`,
    `- By status: ${Object.entries(byStatus).map(([k, v]) => `${k}: ${v}`).join(", ")}`,
    `- Interview-scheduled records: ${apps.filter((x: any) => x?.status === "interview_scheduled").length}`,
    `- Offer-received records: ${apps.filter((x: any) => x?.status === "offer_received").length}`,
  ].join("\n");
}

function helpAnswer(): string {
  const examples: Record<string, string> = {
    find_jobs: "find jobs for a Power BI Developer",
    apply_today: "apply today",
    companies_hiring: "which companies are hiring",
    higher_salary: "find higher salary roles",
    compare_jobs: "compare two jobs",
    explain_match: "explain the match for this job",
    missing_skills: "what skills am I missing",
    improve_resume: "improve my resume",
    interview_prep: "prepare for my interview",
    generate_questions: "generate 8 interview questions",
    learning_plan: "make a 4 week learning plan",
    analyze_performance: "analyze my application performance",
    help: "help",
  };
  const lines = ["I answer only from local data: discovered jobs, your profile, match results, analytics and application records."];
  lines.push("Supported requests:");
  for (const intent of SUPPORTED_INTENTS) lines.push(`- ${intent}: "${examples[intent]}"`);
  return lines.join("\n");
}

/** Build an answer using only the data in ctx. Never invents facts. */
export function groundedAnswer(intent: AssistantIntent, ctx: CareerContext): string {
  switch (intent?.intent) {
    case "find_jobs": return findJobsAnswer(ctx, false);
    case "apply_today": return findJobsAnswer(ctx, true);
    case "companies_hiring": return companiesAnswer(ctx);
    case "higher_salary": return salaryAnswer(ctx);
    case "compare_jobs": return compareAnswer(ctx, intent?.params || {});
    case "explain_match": return explainMatchAnswer(ctx, intent?.params || {});
    case "missing_skills": return missingSkillsAnswer(ctx);
    case "improve_resume": return resumeAnswer(ctx);
    case "interview_prep": return prepAnswer(ctx, intent?.params || {});
    case "generate_questions": return questionsAnswer(ctx, intent?.params || {});
    case "learning_plan": return planAnswer(ctx, intent?.params || {});
    case "analyze_performance": return performanceAnswer(ctx);
    case "help":
    default: return helpAnswer();
  }
}

const SYSTEM_PROMPT = [
  "You are a wording editor for a local-first job assistant.",
  "Rewrite the supplied answer for clarity and grammar only.",
  "Never add, remove, infer or invent any fact, number, name, skill, salary or URL.",
  "Never include API keys, passwords, tokens, email addresses or phone numbers.",
  "Return only the rewritten answer, with no preamble.",
].join(" ");

function sanitizeForPrompt(text: string): string {
  return asText(text)
    .replace(/\b(?:sk|pk|rk)-[A-Za-z0-9]{16,}\b/g, "[redacted]")
    .replace(/\bBearer\s+[A-Za-z0-9._-]{12,}\b/gi, "Bearer [redacted]")
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[email redacted]")
    .replace(/\b\+\d[\d\s()-]{7,}\b/g, "[phone redacted]");
}

function extractGenerated(output: any): string {
  if (typeof output === "string") return output.trim();
  const text = output?.content ?? output?.text ?? output?.answer ?? output?.message;
  return typeof text === "string" ? text.trim() : "";
}

/**
 * Parse, ground, and (optionally) reword. The marker is always prepended.
 * If the generator throws or returns unusable output, the grounded answer is
 * returned unchanged (apart from the marker).
 */
export async function askCareerAssistant(
  text: string,
  ctx: CareerContext,
  aiGenerate?: AIGenerator
): Promise<string> {
  const intent = parseIntent(text);
  const grounded = groundedAnswer(intent, ctx);
  const prefix = `${GROUNDING_MARKER}\n`;

  if (typeof aiGenerate !== "function") return prefix + grounded;

  try {
    const user = `Intent: ${intent.intent}\n\nAnswer to reword:\n${sanitizeForPrompt(grounded)}`;
    const output = await aiGenerate(SYSTEM_PROMPT, user);
    const improved = extractGenerated(output);
    if (!improved) return prefix + grounded;
    // Reject rewrites that introduce links or secrets that were not grounded.
    if (/https?:\/\//i.test(improved) && !/https?:\/\//i.test(grounded)) return prefix + grounded;
    if (/\b(?:sk|pk|rk)-[A-Za-z0-9]{16,}\b|\bBearer\s+[A-Za-z0-9._-]{12,}\b/i.test(improved)) return prefix + grounded;
    const cleaned = improved.replace(new RegExp(`^${GROUNDING_MARKER}\\s*\\n?`, "i"), "").trim();
    return prefix + (cleaned || grounded);
  } catch {
    return prefix + grounded;
  }
}

export default { parseIntent, groundedAnswer, askCareerAssistant, SUPPORTED_INTENTS, GROUNDING_MARKER };
