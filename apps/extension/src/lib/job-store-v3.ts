/**
 * AI JobPilot Pro v3.0 — Unified Job Model & Store.
 *
 * Extends v2 `DiscoveredJob` with the fields required by the v3 spec while
 * preserving every existing field. Additive module; no v2 code modified.
 *
 * Design rules:
 *  - Missing fields stay `undefined` (unknown), never fabricated.
 *  - Salary/experience/posting dates are copied only when the source supplied them.
 *  - Dedupe uses company + title + location + canonical URL + source.
 *  - Storage is chrome.storage.local with an in-memory fallback for Node tests.
 */
import type { DiscoveredJob } from "./v2-contracts";
import { jobId, hashJobKey } from "./job-sources";

export type JobStatusV3 = "discovered" | "saved" | "applied" | "rejected" | "expired";

export interface JobRecordV3 extends DiscoveredJob {
  /** Canonical normalized fields (v3 spec) */
  titleNormalized: string;
  companyNormalized: string;
  locationNormalized: string;
  canonicalUrl: string;
  experienceRequired?: string;
  salaryMin?: number;
  salaryMax?: number;
  salaryCurrency?: string;
  employmentTypeNorm?: string;
  requiredSkills: string[];
  preferredSkills: string[];
  educationRequirements: string[];
  seniority?: string;
  industry?: string;
  lastVerifiedAt: string;
  status: JobStatusV3;
  savedAt?: string;
  appliedAt?: string;
  dedupeKey: string;
  sourceError?: string;
}

export const V3_JOBS_KEY = "v3_jobs";

// ── in-memory fallback (Node) ──────────────────────────────────────────────────
let memoryStore: Record<string, JobRecordV3> = {};
function hasChrome(): boolean {
  return typeof chrome !== "undefined" && !!(chrome as any)?.storage?.local;
}
function readAll(): Promise<Record<string, JobRecordV3>> {
  if (!hasChrome()) return Promise.resolve({ ...memoryStore });
  return new Promise((resolve) => {
    (chrome as any).storage.local.get([V3_JOBS_KEY], (r: any) => resolve(r?.[V3_JOBS_KEY] || {}));
  });
}
function writeAll(records: Record<string, JobRecordV3>): Promise<void> {
  if (!hasChrome()) { memoryStore = { ...records }; return Promise.resolve(); }
  return new Promise((resolve) => (chrome as any).storage.local.set({ [V3_JOBS_KEY]: records }, resolve));
}
/** Test-only helper. */
export function __resetJobStore() { memoryStore = {}; }

// ── normalization helpers ──────────────────────────────────────────────────────
const norm = (s: any): string => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");

function canonicalUrl(url: string): string {
  try {
    const u = new URL(url);
    u.hash = "";
    // strip common tracking params but keep meaningful query params
    for (const k of Array.from(u.searchParams.keys())) {
      if (/^(utm_|fbclid|gclid|ref$|src$|tracking)/i.test(k)) u.searchParams.delete(k);
    }
    return u.toString().replace(/\/$/, "");
  } catch { return String(url || "").trim(); }
}

function toStringArray(v: any): string[] {
  if (Array.isArray(v)) return v.filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim());
  if (typeof v === "string" && v.trim()) return v.split(/[,;|]/).map((s) => s.trim()).filter(Boolean);
  return [];
}

function extractSalary(job: any): { min?: number; max?: number; currency?: string } {
  // Only parse explicit numeric fields; never guess from prose.
  const min = Number(job.salaryMin ?? job.minSalary);
  const max = Number(job.salaryMax ?? job.maxSalary);
  const out: { min?: number; max?: number; currency?: string } = {};
  if (Number.isFinite(min) && min > 0) out.min = min;
  if (Number.isFinite(max) && max > 0) out.max = max;
  if (typeof job.salaryCurrency === "string" && job.salaryCurrency.trim()) out.currency = job.salaryCurrency.trim();
  // A free-text salary is preserved on `salary` but not converted to numbers.
  return out;
}

/** Build a v3 job record from any normalized/discovered job shape. */
export function toJobRecord(input: any): JobRecordV3 | null {
  if (!input || typeof input !== "object") return null;
  const title = String(input.title || "").trim();
  const company = String(input.company || "").trim();
  const url = String(input.url || input.applicationUrl || "").trim();
  if (!title && !company && !url) return null;

  const location = String(input.location || "").trim();
  const canonical = canonicalUrl(url);
  const source = String(input.source || "user-assisted-import");
  const dedupeKey = `v3_${hashJobKey(
    `${norm(company)}|${norm(title)}|${norm(location)}|${norm(canonical)}|${norm(source)}`
  )}`;
  const salary = extractSalary(input);
  const now = new Date().toISOString();

  return {
    // v2 fields (preserved)
    id: input.id || jobId(title, company, url),
    title,
    company,
    url,
    source,
    sourceLabel: input.sourceLabel || source,
    location: location || undefined,
    salary: typeof input.salary === "string" && input.salary.trim() ? input.salary.trim() : undefined,
    description: String(input.description || ""),
    postedAt: typeof input.postedAt === "string" && input.postedAt.trim() ? input.postedAt : undefined,
    deadline: typeof input.deadline === "string" && input.deadline.trim() ? input.deadline : undefined,
    workMode: input.workMode || "unknown",
    employmentType: input.employmentType || undefined,
    directCompanyApply: input.directCompanyApply === true,
    verifiedCompanyPage: input.verifiedCompanyPage || undefined,
    expired: input.expired === true,
    discoveredAt: input.discoveredAt || now,

    // v3 fields
    titleNormalized: norm(title),
    companyNormalized: norm(company),
    locationNormalized: norm(location),
    canonicalUrl: canonical,
    experienceRequired: typeof input.experienceRequired === "string" && input.experienceRequired.trim() ? input.experienceRequired : undefined,
    salaryMin: salary.min,
    salaryMax: salary.max,
    salaryCurrency: salary.currency,
    employmentTypeNorm: input.employmentTypeNorm || (typeof input.employmentType === "string" ? norm(input.employmentType) : undefined),
    requiredSkills: toStringArray(input.requiredSkills),
    preferredSkills: toStringArray(input.preferredSkills),
    educationRequirements: toStringArray(input.educationRequirements),
    seniority: input.seniority || undefined,
    industry: input.industry || undefined,
    lastVerifiedAt: input.lastVerifiedAt || now,
    status: (["discovered", "saved", "applied", "rejected", "expired"].includes(input.status) ? input.status : "discovered") as JobStatusV3,
    savedAt: input.savedAt || undefined,
    appliedAt: input.appliedAt || undefined,
    dedupeKey,
    sourceError: input.sourceError || undefined,
  };
}

/** Merge a new record into an existing one: fill only unknown fields, never
 * overwrite a user-set status or verified data with an empty value. */
export function mergeJobRecord(existing: JobRecordV3, incoming: JobRecordV3): JobRecordV3 {
  const merged: any = { ...existing };
  for (const [k, v] of Object.entries(incoming)) {
    const old = (merged as any)[k];
    const empty = v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);
    if (k === "status" || k === "savedAt" || k === "appliedAt") continue; // user-owned
    if (!empty && (old === undefined || old === null || old === "" || (Array.isArray(old) && old.length === 0))) {
      (merged as any)[k] = v;
    }
  }
  merged.lastVerifiedAt = new Date().toISOString();
  return merged as JobRecordV3;
}

// ── store operations ───────────────────────────────────────────────────────────
export async function getJobsV3(): Promise<JobRecordV3[]> {
  const all = await readAll();
  return Object.values(all || {});
}

export async function getJobV3(idOrKey: string): Promise<JobRecordV3 | null> {
  const all = await readAll();
  return all?.[idOrKey] || Object.values(all || {}).find((j) => j.dedupeKey === idOrKey || j.id === idOrKey) || null;
}

/** Import jobs with dedupe. Returns {added, updated, skipped}. */
export async function upsertJobsV3(inputs: any[]): Promise<{ added: number; updated: number; jobs: JobRecordV3[] }> {
  const all = await readAll();
  let added = 0, updated = 0;
  for (const input of inputs || []) {
    const rec = toJobRecord(input);
    if (!rec) continue;
    const existing = all[rec.dedupeKey];
    if (existing) {
      const merged = mergeJobRecord(existing, rec);
      const changed = JSON.stringify(merged) !== JSON.stringify(existing);
      all[rec.dedupeKey] = merged;
      if (changed) updated++;
    } else {
      all[rec.dedupeKey] = rec;
      added++;
    }
  }
  await writeAll(all);
  return { added, updated, jobs: Object.values(all) };
}

export async function setJobStatusV3(idOrKey: string, status: JobStatusV3): Promise<JobRecordV3 | null> {
  const all = await readAll();
  const key = Object.keys(all).find((k) => k === idOrKey || all[k].dedupeKey === idOrKey || all[k].id === idOrKey);
  if (!key) return null;
  const rec = { ...all[key], status };
  if (status === "saved" && !rec.savedAt) rec.savedAt = new Date().toISOString();
  if (status === "applied" && !rec.appliedAt) rec.appliedAt = new Date().toISOString();
  all[key] = rec;
  await writeAll(all);
  return rec;
}

export async function deleteJobV3(idOrKey: string): Promise<boolean> {
  const all = await readAll();
  const key = Object.keys(all).find((k) => k === idOrKey || all[k].dedupeKey === idOrKey || all[k].id === idOrKey);
  if (!key) return false;
  delete all[key];
  await writeAll(all);
  return true;
}

/** Clear all v3 jobs (explicit user action only). */
export async function clearJobsV3(): Promise<void> { await writeAll({}); }

// ── filtering / sorting (pure, UI-safe) ────────────────────────────────────────
export interface JobFilterV3 {
  query?: string;
  company?: string;
  location?: string;
  workMode?: string;
  minScore?: number;
  source?: string;
  status?: JobStatusV3;
  skills?: string[];
  postedWithinDays?: number;
}
export type JobSortV3 = "match" | "latest" | "salary" | "company" | "experience";

export function filterJobsV3(jobs: JobRecordV3[], f: JobFilterV3 = {}, scores: Record<string, number> = {}): JobRecordV3[] {
  const q = norm(f.query);
  return jobs.filter((j) => {
    if (f.status && j.status !== f.status) return false;
    if (f.company && !norm(j.company).includes(norm(f.company))) return false;
    if (f.location && !norm(j.location).includes(norm(f.location))) return false;
    if (f.workMode && f.workMode !== "any" && j.workMode !== f.workMode) return false;
    if (f.source && j.source !== f.source) return false;
    if (q && ![j.title, j.company, j.description, j.location, ...j.requiredSkills].some((s) => norm(s).includes(q))) return false;
    if (f.minScore != null && (scores[j.dedupeKey] ?? scores[j.id] ?? 0) < f.minScore) return false;
    if (f.skills?.length && !f.skills.every((s) => j.requiredSkills.some((r) => norm(r) === norm(s)))) return false;
    if (f.postedWithinDays != null) {
      if (!j.postedAt) return false; // unknown is not "recent"
      const days = (Date.now() - new Date(j.postedAt).getTime()) / 86400000;
      if (!Number.isFinite(days) || days < 0 || days > f.postedWithinDays) return false;
    }
    return true;
  });
}

export function sortJobsV3(jobs: JobRecordV3[], sort: JobSortV3 = "match", scores: Record<string, number> = {}): JobRecordV3[] {
  const copy = jobs.slice();
  const score = (j: JobRecordV3) => scores[j.dedupeKey] ?? scores[j.id] ?? 0;
  switch (sort) {
    case "match": return copy.sort((a, b) => score(b) - score(a));
    case "latest": return copy.sort((a, b) => (b.postedAt || b.discoveredAt).localeCompare(a.postedAt || a.discoveredAt));
    case "salary": return copy.sort((a, b) => (b.salaryMax ?? b.salaryMin ?? 0) - (a.salaryMax ?? a.salaryMin ?? 0));
    case "company": return copy.sort((a, b) => a.company.localeCompare(b.company));
    case "experience": return copy.sort((a, b) => String(a.experienceRequired || "").localeCompare(String(b.experienceRequired || "")));
    default: return copy;
  }
}
