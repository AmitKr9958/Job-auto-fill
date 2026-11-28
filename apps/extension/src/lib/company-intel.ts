/**
 * AI JobPilot Pro 2.0 — company intelligence (evidence-only).
 *
 * Grounding rule: every value produced here comes from data passed in by the
 * caller (the company name, DiscoveredJob fields, or a caller-supplied URL).
 * Nothing is fetched, guessed, or invented. `recruiter` is null by design.
 */

import type { CompanyIntel, DiscoveredJob } from "./v2-contracts";

export interface CompanyIntelEvidence {
  /** Caller-supplied career URL. Only used when it looks like this company's URL. */
  careerPage?: string;
  industry?: string;
  location?: string;
  department?: string;
  /** Explicit flag from the caller that the supplied career URL was verified. */
  careerPageVerified?: boolean;
}

const CORPORATE_SUFFIXES = new Set([
  "inc", "corp", "corporation", "ltd", "limited", "llc", "llp", "co", "company",
  "plc", "gmbh", "pvt", "private", "group", "the", "holdings", "international",
]);

/** Lowercase, trimmed comparison key for company names. */
function nameKey(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

/** Significant word tokens from a company name, minus generic corporate suffixes. */
function companyTokens(name: string): string[] {
  return nameKey(name)
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 2 && !CORPORATE_SUFFIXES.has(token));
}

function hostnameOf(url: URL): string {
  return url.hostname.toLowerCase().replace(/^www\./, "");
}

function hostnameTokens(url: URL): string[] {
  return hostnameOf(url).split(/[^a-z0-9]+/).filter(Boolean);
}

/** Accept http(s) URLs only; reject relative URLs, javascript:, etc. */
function parseHttpUrl(value: unknown): URL | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Does a URL plausibly belong to this company?
 *
 * A URL qualifies when its HOST (not its path) contains a significant token
 * from the company name (acme.com, careers.acme.io, acme-careers.com), or
 * when its host is already known as an official domain from another job field.
 * Checking only the host prevents ATS URLs like boards.greenhouse.io/acme/123
 * from being mistaken for an official career page.
 */
function looksLikeCompanyUrl(url: URL, name: string, officialHosts: Set<string>): boolean {
  const host = hostnameOf(url);
  if (officialHosts.has(host)) return true;
  const hostTokens = hostnameTokens(url);
  return companyTokens(name).some((token) => hostTokens.includes(token));
}

/**
 * Build an evidence-only company profile from a name, discovered jobs, and
 * optional caller-supplied facts. Open roles are filtered to this company.
 */
export function buildCompanyIntel(
  name: string,
  jobs: DiscoveredJob[],
  evidence?: CompanyIntelEvidence
): CompanyIntel {
  const companyName = typeof name === "string" ? name.trim() : "";
  const key = nameKey(companyName);
  const allJobs = Array.isArray(jobs) ? jobs.filter(Boolean) : [];
  const openRoles = key
    ? allJobs.filter((job) => nameKey(job.company) === key)
    : [];

  // Official domains are gleaned only from job fields that are already
  // evidenced: verifiedCompanyPage, or a direct-apply URL whose host matches
  // a token of the company name.
  const officialHosts = new Set<string>();
  for (const job of openRoles) {
    const verifiedPage = parseHttpUrl(job.verifiedCompanyPage);
    if (verifiedPage) officialHosts.add(hostnameOf(verifiedPage));
    if (job.directCompanyApply === true) {
      const applyUrl = parseHttpUrl(job.url);
      if (applyUrl && looksLikeCompanyUrl(applyUrl, companyName, officialHosts)) {
        officialHosts.add(hostnameOf(applyUrl));
      }
    }
  }

  let careerPage: string | null = null;
  let careerPageVerified = false;
  let careerEvidence: string | null = null;

  // 1) Caller-supplied career URL — only if it looks like this company's URL.
  const supplied = parseHttpUrl(evidence?.careerPage);
  if (supplied && looksLikeCompanyUrl(supplied, companyName, officialHosts)) {
    careerPage = supplied.href;
    careerPageVerified = evidence?.careerPageVerified === true;
    careerEvidence = `Career page supplied by caller: ${careerPage}`;
  }

  // 2) A verified company page attached to one of this company's jobs.
  if (!careerPage) {
    for (const job of openRoles) {
      const candidate = parseHttpUrl(job.verifiedCompanyPage);
      if (candidate && looksLikeCompanyUrl(candidate, companyName, officialHosts)) {
        careerPage = candidate.href;
        careerPageVerified = true; // verifiedCompanyPage is evidenced by contract
        careerEvidence = `Verified company page on job ${job.id}: ${careerPage}`;
        break;
      }
    }
  }

  // 3) A direct-company-apply URL on the official domain.
  if (!careerPage) {
    for (const job of openRoles) {
      if (job.directCompanyApply !== true) continue;
      const candidate = parseHttpUrl(job.url);
      if (candidate && looksLikeCompanyUrl(candidate, companyName, officialHosts)) {
        careerPage = candidate.href;
        careerPageVerified = false;
        careerEvidence = `Direct company apply URL on job ${job.id}: ${careerPage}`;
        break;
      }
    }
  }

  const evidenceLines: string[] = [];
  const addEvidence = (line: string | null | undefined) => {
    if (!line) return;
    if (!evidenceLines.includes(line)) evidenceLines.push(line);
  };
  addEvidence(evidence?.industry?.trim() ? `Industry: ${evidence.industry.trim()}` : null);
  addEvidence(evidence?.location?.trim() ? `Location: ${evidence.location.trim()}` : null);
  addEvidence(evidence?.department?.trim() ? `Department: ${evidence.department.trim()}` : null);
  addEvidence(careerEvidence);

  return {
    name: companyName,
    careerPage,
    careerPageVerified,
    industry: evidence?.industry?.trim() || null,
    location: evidence?.location?.trim() || null,
    department: evidence?.department?.trim() || null,
    openRoles,
    recruiter: null,
    evidence: evidenceLines,
  };
}

/**
 * Conservative title -> department map. Only well-known keywords are mapped;
 * anything unrecognised returns null rather than guessing.
 */
const DEPARTMENT_RULES: { pattern: RegExp; department: string }[] = [
  { pattern: /\bpower\s*bi\b|\bpowerbi\b|\btableau\b|\blooker\b|\bqlik\b|business intelligence|\bbi\s+(developer|analyst|engineer|lead|manager)\b/i, department: "Analytics/BI" },
  { pattern: /\bdata\b|\bdatabase\b|\banalytics\b|\betl\b|\bwarehouse\b|machine\s*learning|data science/i, department: "Data" },
  { pattern: /\bqa\b|quality assurance|\bsdet\b|\btester\b|test engineer/i, department: "QA" },
  { pattern: /\bsecurity\b|\binfosec\b|\bappsec\b|penetration testing/i, department: "Security" },
  { pattern: /\brecruiter\b|talent acquisition|human resources|\bhr\b/i, department: "People" },
  { pattern: /\bproduct manager\b|\bproduct owner\b|\bproduct lead\b/i, department: "Product" },
  { pattern: /\bmarketing\b|\bseo\b|content strategist/i, department: "Marketing" },
  { pattern: /\bsales\b|account executive|business development/i, department: "Sales" },
  { pattern: /\bfinance\b|\baccountant\b|\bcontroller\b/i, department: "Finance" },
  { pattern: /\bdesigner\b|\bux\b|\bui\b|graphic design/i, department: "Design" },
  { pattern: /engineer|developer|programmer|architect|devops|\bsre\b|full.?stack|backend|frontend/i, department: "Engineering" },
  { pattern: /\bsupport\b|customer success|helpdesk/i, department: "Support" },
  { pattern: /\boperations\b|\bops\b/i, department: "Operations" },
];

export function inferDepartment(title: string): string | null {
  if (typeof title !== "string" || !title.trim()) return null;
  for (const rule of DEPARTMENT_RULES) {
    if (rule.pattern.test(title)) return rule.department;
  }
  return null;
}

/** IDs present in current jobs that were not in the previous id set. */
export function diffNewRoles(previousIds: string[], currentJobs: DiscoveredJob[]): string[] {
  const previous = new Set(
    (Array.isArray(previousIds) ? previousIds : []).filter((id) => typeof id === "string" && id)
  );
  const emitted = new Set<string>();
  const result: string[] = [];
  for (const job of Array.isArray(currentJobs) ? currentJobs : []) {
    const id = job?.id;
    if (typeof id !== "string" || !id || previous.has(id) || emitted.has(id)) continue;
    emitted.add(id);
    result.push(id);
  }
  return result;
}
