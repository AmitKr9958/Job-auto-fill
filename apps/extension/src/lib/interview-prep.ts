/**
 * Interview preparation helpers — every line of output is derived from the
 * supplied job description / requiredSkills and the supplied profile.
 * No external resources, recruiters or interviewers are invented.
 */

const STOP = new Set([
  "a", "an", "and", "are", "as", "at", "be", "been", "being", "by", "for", "from", "had", "has", "have",
  "he", "her", "here", "his", "how", "i", "if", "in", "into", "is", "it", "its", "job", "me", "my",
  "of", "on", "or", "our", "role", "she", "should", "that", "the", "their", "them", "then", "there",
  "these", "they", "this", "to", "was", "we", "were", "what", "when", "where", "which", "who", "will",
  "with", "would", "you", "your", "years", "year", "work", "working", "team", "teams", "ability",
  "experience", "experiences", "skills", "skill", "knowledge", "good", "strong", "excellent", "required",
  "preferred", "must", "including", "include", "includes", "etc", "plus", "more", "other", "new",
  "using", "use", "used", "within", "across", "about", "also", "help", "make", "made", "need", "needs",
  "over", "above", "below", "under", "into", "onto", "through", "during", "before", "after", "between",
  "one", "two", "three", "many", "each", "both", "own", "same", "such", "another", "like", "well",
  "related", "responsibilities", "responsibility", "candidate", "position", "company", "opportunity",
  "minimum", "preferred", "required", "must", "plus", "good", "strong", "excellent", "ability",
  "knowledge", "years", "year", "role", "roles", "job", "jobs", "description", "details",
]);

interface KeywordHit {
  term: string;
  source: "requiredSkills" | "job description" | "your profile skills";
  count: number;
  inProfile: boolean;
  proficiency: string | null;
}

interface SimpleJob {
  title: string;
  description: string;
  requiredSkills?: string[] | string;
}

function asText(value: any): string {
  return typeof value === "string" ? value : value == null ? "" : String(value);
}

function words(text: any): string[] {
  return asText(text)
    .toLowerCase()
    .replace(/[^a-z0-9+#.\s-]/g, " ")
    .split(/[\s,;|/()\[\]{}:]+/)
    .map((w) => w.replace(/^[.#-]+|[.#-]+$/g, ""))
    .filter((w) => w.length >= 2 && !STOP.has(w));
}

function profileSkills(profile: any): { name: string; proficiency: string | null }[] {
  const raw = profile?.skills;
  let entries: any[] = [];
  if (Array.isArray(raw)) entries = raw;
  else if (raw && typeof raw === "object") entries = Object.values(raw);
  else if (typeof raw === "string") entries = raw.split(/[,;]/);
  else if (typeof profile?.technicalSkills === "string") entries = profile.technicalSkills.split(/[,;]/);

  return entries
    .map((s: any) => ({
      name: asText(typeof s === "string" ? s : s?.name ?? s?.skill ?? "").trim(),
      proficiency: typeof s === "object" && s ? asText(s.proficiency || "").trim() || null : null,
    }))
    .filter((s) => s.name.length >= 2);
}

function keywordHits(job: SimpleJob, profile: any): KeywordHit[] {
  const skills = profileSkills(profile);
  const skillByLower = new Map(skills.map((s) => [s.name.toLowerCase(), s]));
  const descriptionWords = words(job?.description);
  const requiredRaw = job?.requiredSkills;
  const required: string[] = Array.isArray(requiredRaw)
    ? requiredRaw.map(asText)
    : typeof requiredRaw === "string"
      ? requiredRaw.split(/[,;]/).map((s) => s.trim())
      : [];

  const counts = new Map<string, number>();
  for (const w of descriptionWords) counts.set(w, (counts.get(w) || 0) + 1);

  const hits: KeywordHit[] = [];
  const seen = new Set<string>();
  const consumedWords = new Set<string>();

  const addTerm = (term: string, source: KeywordHit["source"], count: number, consume = false) => {
    if (term.length < 2 || seen.has(term)) return;
    seen.add(term);
    const p = skillByLower.get(term);
    if (consume) for (const w of term.split(/\s+/).filter((x) => x.length >= 2)) consumedWords.add(w);
    hits.push({
      term,
      source,
      count,
      inProfile: Boolean(p),
      proficiency: p?.proficiency || null,
    });
  };

  // Multi-word skills (e.g. "Power BI") are kept whole; their parts are not
  // turned into separate, meaningless interview questions.
  for (const raw of required) {
    const term = asText(raw).toLowerCase().trim();
    if (/\s/.test(term)) addTerm(term, "requiredSkills", 0, true);
  }
  for (const s of skills) {
    const term = s.name.toLowerCase();
    if (!/\s/.test(term) || seen.has(term)) continue;
    const parts = term.split(/\s+/).filter((p) => p.length >= 2);
    if (parts.length > 1 && parts.every((p) => counts.has(p))) {
      addTerm(term, "job description", Math.min(...parts.map((p) => counts.get(p) || 0)), true);
    }
  }

  for (const raw of required) {
    addTerm(asText(raw).toLowerCase().trim(), "requiredSkills", 0);
  }

  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  for (const [term, count] of ranked) {
    if (seen.has(term) || consumedWords.has(term)) continue;
    seen.add(term);
    const p = skillByLower.get(term);
    hits.push({
      term,
      source: "job description",
      count,
      inProfile: Boolean(p),
      proficiency: p?.proficiency || null,
    });
  }

  for (const s of skills) {
    const term = s.name.toLowerCase();
    if (seen.has(term)) continue;
    seen.add(term);
    hits.push({ term, source: "your profile skills", count: 0, inProfile: true, proficiency: s.proficiency });
  }

  return hits;
}

function evidenceFor(hit: KeywordHit): string {
  const where = hit.source === "requiredSkills"
    ? "the job's requiredSkills field"
    : hit.source === "job description"
      ? "the job description"
      : "your profile skills";
  const count = hit.source === "job description" && hit.count > 1 ? ` (${hit.count} times)` : "";
  const profile = hit.inProfile
    ? " and is listed in your profile skills" + (hit.proficiency ? ` (${hit.proficiency})` : "")
    : " and is not listed in your profile skills";
  return `"${hit.term}" appears in ${where}${count}${profile}.`;
}

const TEMPLATES = [
  (kw: string, title: string) => `How have you applied ${kw} in work relevant to a ${title} role?`,
  (kw: string) => `Walk through a specific problem you solved using ${kw} and the outcome you measured.`,
  (kw: string) => `What does a correct, production-quality use of ${kw} look like to you?`,
  (kw: string, title: string) => `Which parts of your background map to the ${kw} requirement for this ${title} position?`,
  (kw: string) => `Describe a mistake or trade-off you made with ${kw} and what you changed afterwards.`,
  (kw: string) => `How would you explain ${kw} to a non-technical stakeholder?`,
  (kw: string, title: string) => `Given the ${title} posting, which ${kw} scenarios would you expect to handle first?`,
  (kw: string) => `What evidence from your own projects demonstrates ${kw}?`,
];

/** Build interview questions strictly from job keywords and profile skills. */
export function generateQuestions(
  job: { title: string; description: string; requiredSkills?: string[] | string },
  profile: any,
  count = 8
): { question: string; why: string }[] {
  const total = Math.max(0, Math.min(50, Math.floor(Number(count) || 0)));
  if (total === 0) return [];

  const hits = keywordHits(job || { title: "", description: "" }, profile);
  if (!hits.length) return [];
  const title = asText(job?.title).trim() || "this";

  const result: { question: string; why: string }[] = [];
  for (let i = 0; i < total; i++) {
    const hit = hits[i % hits.length];
    const template = TEMPLATES[i % TEMPLATES.length];
    result.push({ question: template(hit.term, title), why: evidenceFor(hit) });
  }
  return result;
}

/**
 * Spread missing skills across weeks. Tasks mention only the supplied skills —
 * no courses, books, sites or other resources are invented.
 */
export function learningPlan(
  missingSkills: string[],
  weeks = 4
): { week: number; focus: string; tasks: string[] }[] {
  const skills = (Array.isArray(missingSkills) ? missingSkills : [])
    .map((s) => asText(s).trim())
    .filter((s) => s.length > 0);
  const total = Math.max(0, Math.min(52, Math.floor(Number(weeks) || 0)));
  if (!skills.length || total === 0) return [];

  const plan: { week: number; focus: string; tasks: string[] }[] = [];
  for (let w = 0; w < total; w++) {
    let assigned = skills.filter((_, i) => i % total === w);
    if (!assigned.length) assigned = [skills[w % skills.length]];
    const tasks: string[] = [];
    for (const s of assigned) {
      tasks.push(`Review the fundamentals of ${s} using material you already have locally.`);
      tasks.push(`Work through a small self-contained exercise that applies ${s}.`);
      tasks.push(`Record a concrete example of ${s} so it can be added to your profile evidence.`);
    }
    plan.push({ week: w + 1, focus: assigned.join(" + "), tasks });
  }
  return plan;
}

/** Checklist items grounded in the supplied job and profile only. */
export function interviewChecklist(job: SimpleJob, profile: any): string[] {
  const items: string[] = [];
  const title = asText(job?.title).trim();
  const description = asText(job?.description).trim();
  const hits = keywordHits(job || { title: "", description: "" }, profile);

  if (title && description) {
    items.push(`Re-read the ${title} requirements in the local job description.`);
  } else if (title) {
    items.push(`Re-read the local ${title} posting details you have on file.`);
  }

  for (const hit of hits.slice(0, 6)) {
    const suffix = hit.inProfile
      ? " — you list it in your profile skills" + (hit.proficiency ? ` (${hit.proficiency})` : "")
      : " — it is not listed in your profile skills";
    items.push(`Prepare a specific example involving ${hit.term}${suffix}.`);
  }

  const expTitle = asText(profile?.experience?.[0]?.title).trim();
  if (expTitle && title) {
    items.push(`Map your ${expTitle} experience to the ${title} requirements listed above.`);
  }

  const skills = profileSkills(profile).map((s) => s.name);
  if (skills.length) {
    items.push(`Be ready to reference the skills recorded in your profile: ${skills.slice(0, 8).join(", ")}.`);
  }

  if (!items.length) {
    items.push("No local job description, job title or profile skills were supplied to build a checklist.");
  }
  return items;
}
