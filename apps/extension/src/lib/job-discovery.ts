/**
 * AI JobPilot Pro 2.0 — pure discovery pipeline.
 *
 * This module never fetches anything from the network. It combines job data
 * the user imported with jobs detected on pages they navigated to, applies a
 * conservative query filter, dedupes, and flags expired postings using the
 * deadline field only. See job-sources.ts for the ethical source policy.
 */

import type { DiscoveredJob, SearchQuery, SourceCapability } from "./v2-contracts";
import { SOURCES, normalizeJob, sourceLabel } from "./job-sources";

/** Count populated fields so dedupe can prefer the richer record. */
function richness(job: DiscoveredJob): number {
  let n = 0;
  for (const value of Object.values(job as unknown as Record<string, any>)) {
    if (value === undefined || value === null || value === "") continue;
    if (typeof value === "boolean") {
      if (value) n++;
    } else {
      n++;
    }
  }
  return n;
}

/**
 * Dedupe by stable id. When two entries share an id, the one with more
 * populated fields wins; ties keep the first occurrence. Output preserves the
 * order in which ids were first seen.
 */
export function dedupeJobs(jobs: DiscoveredJob[]): DiscoveredJob[] {
  const chosen = new Map<string, DiscoveredJob>();
  const order: string[] = [];
  for (const job of jobs) {
    if (!job || !job.id) continue;
    const existing = chosen.get(job.id);
    if (!existing) {
      chosen.set(job.id, job);
      order.push(job.id);
    } else if (richness(job) > richness(existing)) {
      chosen.set(job.id, job);
    }
  }
  return order.map((id) => chosen.get(id)).filter((j): j is DiscoveredJob => !!j);
}

function includesTerm(haystack: string, needle: string): boolean {
  return haystack.toLowerCase().includes(needle.toLowerCase().trim());
}

/** Parse a salary string into [lower, upper]. Returns null when not evidenced. */
function salaryBounds(value: string | undefined): [number, number] | null {
  if (!value || !value.trim()) return null;
  const nums = (value.match(/\d+(?:\.\d+)?/g) || []).map(Number).filter((n) => Number.isFinite(n));
  if (!nums.length) return null;
  const factor = /lpa|lac|lakh/i.test(value) ? 100000 : /(?:^|\d)\s*k\b/i.test(value) ? 1000 : 1;
  return [Math.min(...nums) * factor, Math.max(...nums) * factor];
}

/** Extract the largest stated experience in years from description text. */
function statedExperienceYears(job: DiscoveredJob): number | null {
  const text = `${job.title || ""} ${job.description || ""}`;
  const matches = text.match(/(\d+(?:\.\d+)?)\s*\+?\s*(?:years|yrs|yr)\b/gi) || [];
  const years = matches
    .map((m) => Number((m.match(/\d+(?:\.\d+)?/) || [])[0]))
    .filter((n) => Number.isFinite(n));
  return years.length ? Math.max(...years) : null;
}

function parseDate(value: string | undefined): Date | null {
  if (!value || !value.trim()) return null;
  // Date-only deadlines should remain valid through the end of that day.
  const text = /^\d{4}-\d{2}-\d{2}$/.test(value.trim()) ? `${value.trim()}T23:59:59` : value.trim();
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Conservative filter: every requested field must be evidenced on the job.
 * Missing salary/location/experience/postedAt/workMode/employmentType never
 * passes a filter that asks for it. `titles` and `skills` match any term.
 * `q.sources` is intentionally not applied here — source policy belongs to
 * discoverJobs, which reports capabilities rather than pretending to fetch.
 */
export function filterJobsByQuery(jobs: DiscoveredJob[], q: SearchQuery): DiscoveredJob[] {
  const titles = (q.titles || []).map((t) => String(t).trim()).filter(Boolean);
  const skills = (q.skills || []).map((s) => String(s).trim()).filter(Boolean);
  const location = q.location ? String(q.location).trim() : "";
  const company = q.company ? String(q.company).trim() : "";
  const now = Date.now();

  return jobs.filter((job) => {
    if (!job || !job.title) return false;

    if (titles.length && !titles.some((t) => includesTerm(job.title, t))) return false;

    if (skills.length) {
      const haystack = `${job.title || ""} ${job.description || ""}`;
      if (!job.description || !skills.some((s) => includesTerm(haystack, s))) return false;
    }

    if (location && (!job.location || !includesTerm(job.location, location))) return false;
    if (company && (!job.company || !includesTerm(job.company, company))) return false;

    if (q.minSalary !== undefined || q.maxSalary !== undefined) {
      const bounds = salaryBounds(job.salary);
      if (!bounds) return false;
      if (q.minSalary !== undefined && bounds[1] < q.minSalary) return false;
      if (q.maxSalary !== undefined && bounds[0] > q.maxSalary) return false;
    }

    if (q.minExperience !== undefined) {
      const years = statedExperienceYears(job);
      if (years === null || years < q.minExperience) return false;
    }

    if (q.postedWithinDays !== undefined) {
      const posted = parseDate(job.postedAt);
      if (!posted) return false;
      const ageDays = Math.max(0, (now - posted.getTime()) / 86400000);
      if (ageDays > q.postedWithinDays) return false;
    }

    if (q.workMode && q.workMode !== "any") {
      if (!job.workMode || job.workMode === "unknown" || job.workMode !== q.workMode) return false;
    }

    if (q.employmentType) {
      if (!job.employmentType || !includesTerm(job.employmentType, q.employmentType)) return false;
    }

    return true;
  });
}

/**
 * Flag expired jobs using the deadline field only. A missing or unparseable
 * deadline leaves the existing `expired` value untouched; postedAt is never
 * used to infer expiry.
 */
export function markExpired(jobs: DiscoveredJob[], now: Date = new Date()): DiscoveredJob[] {
  const nowMs = now.getTime();
  return jobs.map((job) => {
    if (!job) return job;
    const deadline = parseDate(job.deadline);
    if (!deadline) return job;
    const expired = deadline.getTime() < nowMs;
    return expired === job.expired ? job : { ...job, expired };
  });
}

/**
 * Compose the discovery result from user imports and on-page detections.
 * No source is contacted. Filter → dedupe → expiry-marking only.
 */
export async function discoverJobs(
  query: SearchQuery,
  ctx: { imports?: DiscoveredJob[]; onPage?: DiscoveredJob[] }
): Promise<{ jobs: DiscoveredJob[]; sources: SourceCapability[]; notes: string[] }> {
  const imports = (ctx && ctx.imports) || [];
  const onPage = (ctx && ctx.onPage) || [];
  const notes: string[] = [];

  // Normalize defensively so callers can pass loosely-shaped records without
  // breaking downstream consumers. Empty/invalid records are dropped.
  const pool: DiscoveredJob[] = [];
  for (const job of imports) {
    const normalized = normalizeJob(job, (job && job.source) || "manual-import");
    if (normalized) pool.push(normalized);
  }
  for (const job of onPage) {
    const normalized = normalizeJob(job, (job && job.source) || "manual-import");
    if (normalized) pool.push(normalized);
  }

  const filtered = filterJobsByQuery(pool, query);
  const deduped = dedupeJobs(filtered);
  const jobs = markExpired(deduped, new Date());

  const requested = (query && query.sources ? query.sources : []).filter(Boolean);
  const sources = requested.length
    ? SOURCES.filter((s) => requested.includes(s.id))
    : SOURCES.slice();

  // Honest, explicit capability disclosure — always present in the result.
  notes.push(
    "No automatic scraping is performed: Naukri, Indeed, Glassdoor, Wellfound, Foundit, Instahyre, Cutshort and Hirist are user-assisted-import sources — only details the user supplies are normalized."
  );
  notes.push(
    "LinkedIn is permitted-automation limited to content-script detection on public job listing pages the user navigated to; no crawling or fetching of search results."
  );
  notes.push(
    "Company career pages and ATS boards are company-page adapters, read only on pages the user visits; no background requests."
  );

  const userAssistedRequested = requested.filter((id) => {
    const s = SOURCES.find((c) => c.id === id);
    return s ? s.mode === "user-assisted-import" : false;
  });
  if (userAssistedRequested.length) {
    notes.push(
      `Requested source(s) ${userAssistedRequested.join(", ")} are user-assisted-import only; discoverJobs did not contact them.`
    );
  }
  const unknownSources = requested.filter((id) => !SOURCES.some((s) => s.id === id));
  if (unknownSources.length) {
    notes.push(`Unknown source id(s) ignored: ${unknownSources.map(sourceLabel).join(", ")}.`);
  }
  notes.push(
    imports.length
      ? `Normalized ${imports.length} user-supplied import record(s).`
      : "No user-supplied imports were provided."
  );
  notes.push(
    onPage.length
      ? `Accepted ${onPage.length} on-page detected record(s) supplied by the caller.`
      : "No on-page detections were supplied."
  );
  notes.push(
    `${pool.length} candidate(s) → ${filtered.length} after query filters → ${deduped.length} after dedupe; ${jobs.filter((j) => j.expired).length} marked expired by deadline.`
  );
  notes.push(
    "Filters are conservative: jobs without evidence for a requested salary, location, experience, posting date, work mode or employment type are excluded."
  );

  return { jobs, sources, notes };
}
