/**
 * Universal page detection using multiple signals — never URL-only.
 * Works for SPAs via watchSPA(), which reports navigation changes.
 */

export type PageKind = "job_detail" | "job_listing" | "application" | "registration" | "screening" | "resume_upload" | "unknown";

export interface PageDetection {
  kind: PageKind;
  confidence: number;
  signals: string[];
  job: { title: string; company: string; location: string; description: string; url: string; postedAt: string } | null;
  hasForm: boolean;
  fieldCount: number;
}

function text(doc: Document): string {
  return (doc.body?.innerText || doc.body?.textContent || "").replace(/\s+/g, " ").slice(0, 4000);
}

function jsonLdJob(doc: Document): PageDetection["job"] | null {
  const scripts = Array.from(doc.querySelectorAll('script[type="application/ld+json"]'));
  for (const s of scripts) {
    try {
      const parsed = JSON.parse(s.textContent || "");
      const candidates = Array.isArray(parsed) ? parsed : [parsed];
      for (const node of candidates) {
        const job = node?.["@type"] === "JobPosting" ? node : null;
        if (job) {
          return {
            title: job.title || "", company: job.hiringOrganization?.name || "",
            location: job.jobLocation?.address ? [job.jobLocation.address.addressLocality, job.jobLocation.address.addressRegion].filter(Boolean).join(", ") : "",
            description: String(job.description || "").replace(/<[^>]+>/g, " ").slice(0, 2000),
            url: job.url || "", postedAt: job.datePosted || "",
          };
        }
      }
    } catch { /* malformed JSON-LD is ignored */ }
  }
  return null;
}

export function detectPageContext(doc: Document = document, url: string = location.href): PageDetection {
  const signals: string[] = [];
  const title = doc.title || "";
  const h1 = doc.querySelector("h1")?.textContent?.trim() || "";
  const body = text(doc);
  const inputs = doc.querySelectorAll("input:not([type=hidden]),select,textarea").length;
  const forms = doc.querySelectorAll("form").length;
  const ld = jsonLdJob(doc);

  if (ld?.title) signals.push("structured-data:JobPosting");
  if (/job|career|vacancy|position|role|hiring|apply|application/i.test(title)) signals.push("title");
  if (/job|career|vacancy|hiring|apply|submit application/i.test(h1)) signals.push("heading");
  if (forms > 0) signals.push(`forms:${forms}`);
  if (inputs > 2) signals.push(`fields:${inputs}`);
  if (/submit application|apply now|continue application|complete application/i.test(body)) signals.push("apply-button");
  if (/resume|cv upload|upload your resume/i.test(body)) signals.push("resume-upload");
  if (/why are you interested|why should we hire|describe your experience|work authorization/i.test(body)) signals.push("screening-question");
  if (/create (your )?(account|profile)|candidate profile|registration/i.test(body)) signals.push("registration");
  if (/greenhouse|lever|workday|icims|smartrecruiters|ashby|taleo|jobvite|bamboohr|workable|naukri|foundit|linkedin/i.test(url + " " + title)) signals.push("known-platform-url");

  const score = (...keys: string[]) => keys.filter((k) => signals.some((s) => s.startsWith(k))).length;
  let kind: PageKind = "unknown";
  let confidence = 0;

  if (score("resume-upload") && inputs > 0) { kind = "resume_upload"; confidence = 0.78; }
  else if (score("screening-question") && inputs > 0) { kind = "screening"; confidence = 0.8; }
  else if (score("registration") && inputs > 0) { kind = "registration"; confidence = 0.72; }
  else if ((forms > 0 || inputs > 3) && (score("apply-button") || score("title") || score("heading") || score("known-platform-url"))) {
    kind = "application"; confidence = 0.85;
  } else if (ld || (score("title") && score("heading"))) {
    kind = "job_detail"; confidence = ld ? 0.95 : 0.7;
  } else if (/jobs?|careers?|openings|positions/i.test(url) && inputs <= 2) {
    kind = "job_listing"; confidence = 0.6;
  }
  if (!signals.length) confidence = 0;

  const job = ld || (kind === "job_detail" || kind === "application"
    ? {
        title: h1 || title,
        company: (doc.querySelector('meta[property="og:site_name"]') as HTMLMetaElement)?.content || "",
        location: "",
        description: body.slice(0, 2000),
        url,
        postedAt: "",
      }
    : null);

  return { kind, confidence, signals, job, hasForm: forms > 0 || inputs > 0, fieldCount: inputs };
}

/** Observe SPA route changes. Returns an unsubscribe function. */
export function watchSPA(callback: (url: string) => void): () => void {
  let last = location.href;
  const fire = () => {
    if (location.href !== last) {
      last = location.href;
      callback(last);
    }
  };
  const originalPush = history.pushState;
  const originalReplace = history.replaceState;
  history.pushState = function (...args: any[]) {
    const result = originalPush.apply(this, args as any);
    setTimeout(fire, 0);
    return result;
  };
  history.replaceState = function (...args: any[]) {
    const result = originalReplace.apply(this, args as any);
    setTimeout(fire, 0);
    return result;
  };
  window.addEventListener("popstate", fire);
  const titleObserver = new MutationObserver(fire);
  titleObserver.observe(document.documentElement, { childList: true, subtree: true });
  return () => {
    history.pushState = originalPush;
    history.replaceState = originalReplace;
    window.removeEventListener("popstate", fire);
    titleObserver.disconnect();
  };
}
