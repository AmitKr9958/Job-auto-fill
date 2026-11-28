/**
 * AI JobPilot Pro 2.0 — source adapters and import normalization.
 *
 * Ethical boundary (do not remove):
 *  - Naukri, Indeed, Glassdoor, Wellfound, Foundit, Instahyre, Cutshort and
 *    Hirist are USER-ASSISTED-IMPORT only. This module never fetches them.
 *    It only normalizes job data the user pastes or imports from a page they
 *    visited themselves.
 *  - LinkedIn is PERMITTED-AUTOMATION limited to content-script detection on
 *    public job listing pages the user navigated to. No crawling, no scraping
 *    of search result sets, no auth bypass.
 *  - Company career pages and ATS boards are COMPANY-PAGE adapters: they read
 *    only the page currently in front of the user via content-script detection.
 *
 * All functions here are pure: no network, no DOM, no chrome APIs.
 */

import type { DiscoveredJob, SourceCapability } from "./v2-contracts";

export const SOURCES: SourceCapability[] = [
  {
    id: "linkedin-public",
    label: "LinkedIn (public listing)",
    mode: "permitted-automation",
    requiresAuth: false,
    respectsRobots: true,
    notes:
      "Content-script detection only on public job listing pages the user navigated to. No crawling, no search-result scraping, no automated pagination.",
  },
  {
    id: "company-careers",
    label: "Company career page",
    mode: "company-page",
    requiresAuth: false,
    respectsRobots: true,
    notes:
      "Reads only the company career page currently open in the user's browser via content-script detection. No background crawling.",
  },
  {
    id: "ats-boards",
    label: "ATS board (Greenhouse / Lever / Workday / Ashby)",
    mode: "company-page",
    requiresAuth: false,
    respectsRobots: true,
    notes:
      "Company-operated applicant-tracking boards, read only when the user visits the board. No bulk fetching of board APIs and no background crawling.",
  },
  {
    id: "manual-import",
    label: "Manual import",
    mode: "user-assisted-import",
    requiresAuth: false,
    respectsRobots: true,
    notes:
      "Normalizes pasted text, JSON, or details copied from pages the user visited. No automatic fetching and no invented fields.",
  },
  {
    id: "naukri",
    label: "Naukri",
    mode: "user-assisted-import",
    requiresAuth: true,
    respectsRobots: true,
    notes:
      "User-assisted-import only. The extension never scrapes Naukri; it normalizes job details the user pastes or exports.",
  },
  {
    id: "indeed",
    label: "Indeed",
    mode: "user-assisted-import",
    requiresAuth: false,
    respectsRobots: true,
    notes:
      "User-assisted-import only. The extension never scrapes Indeed; it normalizes job details the user pastes or exports.",
  },
  {
    id: "wellfound",
    label: "Wellfound",
    mode: "user-assisted-import",
    requiresAuth: false,
    respectsRobots: true,
    notes:
      "User-assisted-import only. The extension never scrapes Wellfound; it normalizes job details the user pastes or exports.",
  },
  {
    id: "glassdoor",
    label: "Glassdoor",
    mode: "user-assisted-import",
    requiresAuth: true,
    respectsRobots: true,
    notes:
      "User-assisted-import only. The extension never scrapes Glassdoor; it normalizes job details the user pastes or exports.",
  },
  {
    id: "foundit",
    label: "Foundit",
    mode: "user-assisted-import",
    requiresAuth: true,
    respectsRobots: true,
    notes:
      "User-assisted-import only. The extension never scrapes Foundit; it normalizes job details the user pastes or exports.",
  },
  {
    id: "instahyre",
    label: "Instahyre",
    mode: "user-assisted-import",
    requiresAuth: true,
    respectsRobots: true,
    notes:
      "User-assisted-import only. The extension never scrapes Instahyre; it normalizes job details the user pastes or exports.",
  },
  {
    id: "cutshort",
    label: "Cutshort",
    mode: "user-assisted-import",
    requiresAuth: true,
    respectsRobots: true,
    notes:
      "User-assisted-import only. The extension never scrapes Cutshort; it normalizes job details the user pastes or exports.",
  },
  {
    id: "hirist",
    label: "Hirist",
    mode: "user-assisted-import",
    requiresAuth: true,
    respectsRobots: true,
    notes:
      "User-assisted-import only. The extension never scrapes Hirist; it normalizes job details the user pastes or exports.",
  },
];

const SOURCE_LABELS: Record<string, string> = SOURCES.reduce(
  (acc, s) => {
    acc[s.id] = s.label;
    return acc;
  },
  {} as Record<string, string>
);

/** Look up a capability by adapter id. */
export function getSource(id: string): SourceCapability | undefined {
  return SOURCES.find((s) => s.id === id);
}

/** Human label for a source id; unknown ids are prettified, never invented as facts. */
export function sourceLabel(id: string): string {
  if (SOURCE_LABELS[id]) return SOURCE_LABELS[id];
  return String(id || "unknown-source")
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Small deterministic FNV-1a string hash. No crypto, no randomness: the same
 * input always yields the same id across sessions and machines.
 */
export function hashJobKey(input: string): string {
  let h = 2166136261 >>> 0;
  const s = String(input || "");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/** Stable dedupe key derived only from the evidence triplet. */
export function jobId(title: string, company: string, url: string): string {
  return `job_${hashJobKey(
    `${title || ""}|${company || ""}|${url || ""}`.trim().toLowerCase()
  )}`;
}

function firstString(...values: any[]): string {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
  }
  return "";
}

function normalizeWorkMode(value: string): DiscoveredJob["workMode"] {
  const v = value.toLowerCase();
  if (/hybrid/.test(v)) return "hybrid";
  if (/remote|work[- ]?from[- ]?home|wfh|virtual/.test(v)) return "remote";
  if (/on[- ]?site|in[- ]?office|office[- ]?based/.test(v)) return "onsite";
  return "unknown";
}

function salaryToString(value: any): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (value && typeof value === "object") {
    const range = firstString(value.range, value.text, value.display);
    if (range) return range;
    const min = value.min ?? value.from ?? value.minSalary;
    const max = value.max ?? value.to ?? value.maxSalary;
    if (min !== undefined || max !== undefined) {
      return `${min === undefined ? "" : min}${max === undefined ? "" : " - " + max}`.trim();
    }
  }
  return "";
}

/**
 * Normalize a user-supplied or content-script-detected job record.
 * Returns null when there is not enough evidence to identify a job
 * (a title plus at least a company or URL). Missing fields stay missing —
 * nothing is guessed.
 */
export function normalizeJob(raw: any, sourceId: string): DiscoveredJob | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;

  const r: any = raw;
  const nested = [r.job, r.data, r.attributes, r.result].find(
    (v: any) => v && typeof v === "object" && !Array.isArray(v)
  ) as any;

  // Top-level keys always win; common nested wrappers are a fallback.
  const pick = (...keys: string[]): string =>
    firstString(
      ...keys.map((k) => r[k]),
      ...keys.map((k) => nested && nested[k])
    );

  const title = pick("title", "jobTitle", "job_title", "position", "role", "designation", "postingTitle");
  const company = pick("company", "companyName", "company_name", "employer", "organization", "org");
  const url = pick("url", "jobUrl", "job_url", "applyUrl", "link", "href", "canonicalUrl");

  if (!title || (!company && !url)) return null;

  const description = pick(
    "description",
    "jobDescription",
    "job_description",
    "details",
    "summary",
    "about",
    "descriptionText"
  );
  const location = pick("location", "jobLocation", "job_location", "city", "locationName", "place");
  const salary = salaryToString(
    r.salary ?? r.compensation ?? r.ctc ?? r.pay ?? r.salaryRange ??
      (nested && (nested.salary ?? nested.compensation ?? nested.ctc))
  );
  const postedAt = pick("postedAt", "postedDate", "datePosted", "posted", "publishedAt", "createdAt");
  const deadline = pick("deadline", "lastDate", "applyBy", "validThrough", "expiresAt", "closingDate");
  const workModeRaw = pick("workMode", "workplaceType", "remoteType", "mode", "jobType");
  const employmentType = pick("employmentType", "employment_type", "jobType", "employeeType", "contractType");
  const discoveredAt = pick("discoveredAt", "foundAt", "addedAt") || new Date().toISOString();
  const verifiedCompanyPage = pick("verifiedCompanyPage", "careerPageVerifiedUrl");

  const explicitApply = r.directCompanyApply ?? r.directApply ?? (nested && nested.directCompanyApply);
  // Only claim direct-company apply when there is explicit evidence, or when
  // the record came from a company-page adapter.
  const directCompanyApply =
    typeof explicitApply === "boolean"
      ? explicitApply
      : sourceId === "company-careers" || sourceId === "ats-boards";

  const expiredRaw = r.expired ?? r.isExpired ?? (nested && nested.expired);

  const job: DiscoveredJob = {
    id: jobId(title, company, url),
    title,
    company,
    url,
    source: sourceId || "manual-import",
    sourceLabel: sourceLabel(sourceId),
    location: location || undefined,
    salary: salary || undefined,
    description,
    postedAt: postedAt || undefined,
    deadline: deadline || undefined,
    workMode: normalizeWorkMode(workModeRaw),
    employmentType: employmentType || undefined,
    directCompanyApply,
    expired: expiredRaw === true,
    discoveredAt,
  };

  if (verifiedCompanyPage) job.verifiedCompanyPage = verifiedCompanyPage;

  return job;
}

/**
 * Parse text the user supplied: either a JSON array (or { jobs: [...] }), or
 * newline-separated `Title | Company | URL` lines. Empty/missing fields are
 * left undefined by normalizeJob — no synthesized data.
 */
export function parseUserImport(text: string, sourceId = "manual-import"): DiscoveredJob[] {
  if (typeof text !== "string") return [];
  let cleaned = text.replace(/^\uFEFF/, "").trim();
  if (!cleaned) return [];
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  if (!cleaned) return [];

  if (cleaned.startsWith("[") || cleaned.startsWith("{")) {
    try {
      const parsed = JSON.parse(cleaned);
      const list: any[] = Array.isArray(parsed)
        ? parsed
        : parsed && Array.isArray(parsed.jobs)
          ? parsed.jobs
          : parsed && typeof parsed === "object"
            ? [parsed]
            : [];
      return list
        .map((entry: any) => normalizeJob(entry, sourceId))
        .filter((j: DiscoveredJob | null): j is DiscoveredJob => j !== null);
    } catch {
      // Malformed JSON: fall through and treat the text as pipe-delimited lines.
    }
  }

  const jobs: DiscoveredJob[] = [];
  for (const line of cleaned.split(/\r?\n/)) {
    if (!line.includes("|")) continue;
    const parts = line.split("|").map((p) => p.trim());
    if (/^title$/i.test(parts[0]) && /^company$/i.test(parts[1] || "")) continue; // header row
    const [title, company, url] = parts;
    if (!title) continue;
    const job = normalizeJob({ title, company, url }, sourceId);
    if (job) jobs.push(job);
  }
  return jobs;
}
