/**
 * Job detection and metadata extraction utilities
 *
 * These utilities detect job postings on web pages and extract
 * relevant job data (title, company, location, salary, URL, etc.)
 */

import "./messaging";

/**
 * Detect if the current page contains a job posting
 *
 * Returns true if a job posting is detected, false otherwise
 */
export async function detectJobPosting(): Promise<boolean> {
  try {
    // Check URL patterns for common job sites
    const url = window.location.href;
    const jobSitePatterns = [
      "naukri.com",
      "linkedin.com/jobs",
      "indeed.com",
      "glassdoor.com",
      "foundit.in",
      "wellfound.com",
      "companycareers.com",
      "jobs.google",
      "greenhouse.io",
      "lever.co",
      "myworkdayjobs.com",
      "workday.com",
      "jobs.ashbyhq.com",
      "icims.com",
      "smartrecruiters.com",
    ];

    const isJobSite = jobSitePatterns.some((pattern) => url.includes(pattern));

    if (!isJobSite) {
      // Detect job-like content on any page, including local ATS test forms.
      const h1 = document.querySelector("h1")?.textContent?.trim() || "";
      const mainText = (document.querySelector("main")?.textContent || "").slice(0, 2000);
      const haystack = `${document.title} ${h1} ${mainText}`.toLowerCase();
      return /job|career|vacancy|opportunity|role|position|hiring|apply|application|opening/i.test(haystack);
    }

    return isJobSite;
  } catch (error) {
    return false;
  }
}

/* * Alias for detectJobPosting - detect if the current page contains a job posting
 */
export const detectJobOnPage = detectJobPosting;
/*
 * Extract metadata from the current job page
 *
 * Returns an object with job details or null if no job is detected
 */
export async function extractJobMetadata(): Promise<JobMetadata | null> {
  try {
    const url = window.location.href;
    const title = document.title.trim();
    const h1 = document.querySelector("h1")?.textContent?.trim() || "";
    const h2 = document.querySelector("h2")?.textContent?.trim() || "";
    const metaOgSiteName = document.querySelector('meta[property="og:site_name"]') as HTMLMetaElement | null;
    const metaAuthor = document.querySelector('meta[name="author"]') as HTMLMetaElement | null;
    const companyElement = metaOgSiteName?.content || metaAuthor?.content ||
      document.querySelector("dd.company")?.textContent?.trim() ||
      h2 ||
      "";

    // Extract via fallback
    const location = extractLocation();
    const salary = extractSalary();
    const description = extractDescription();
    const source = extractSource(url);

    return {
      url,
      title: title || h1,
      company: companyElement,
      location,
      salary,
      description,
      source: source || "unknown",
      detectedAt: new Date().toISOString(),
    };
  } catch (error) {
    console.error("[JobPilot Pro] Job metadata extraction error:", error);
    return null;
  }
}

/**
 * Extract location from the page
 */
function extractLocation(): string {
  try {
    const elementsArray = Array.from(document.querySelectorAll("meta[property*='location']"));
    for (const el of elementsArray) {
      const content = el.getAttribute("content");
      if (content?.toLowerCase().includes("location")) {
        return content;
      }
    }

    const locationElements = document.querySelectorAll("span[class*='location']");
    if (locationElements.length > 0) {
      return locationElements[0].textContent?.trim() || "";
    }

    const h1 = document.querySelector("h1")?.textContent?.trim() || "";
    const h2 = document.querySelector("h2")?.textContent?.trim() || "";
    const title = document.title.toLowerCase();

    if (/\d{5}/.test(title) || /\b(NCR|Gurgaon|Gurugaram|Noida|Delhi)\b/i.test(title)) {
      return title;
    }

    return "";
  } catch {
    return "";
  }
}

/**
 * Extract salary information from the page
 */
function extractSalary(): string {
  try {
    const selectors = [
      "meta[property*='salary']",
      "meta[name*='salary']",
      "span[class*='salary']",
      "div[class*='salary']",
    ];

    for (const selector of selectors) {
      const elements = document.querySelectorAll(selector);
      if (elements.length > 0) {
        return elements[0].textContent?.trim() || "";
      }
    }

    // Try to find salary in page text
    const text = document.body?.innerText || "";
    const salaryMatch = text.match(/[₹$]?\s?[\d,]+(\.\d+)?\s?(LPA|K|PA|hr|month)/i);
    if (salaryMatch) {
      return salaryMatch[0];
    }

    return "";
  } catch {
    return "";
  }
}

/**
 * Extract job description from the page
 */
function extractDescription(): string {
  try {
    // Try multiple selectors for job description
    const selectors = [
      "div[class*='description']",
      "div[class*='job-description']",
      "div[class*='details']",
      "section[class*='description']",
      "[data-testid='job-description']",
      "article[class*='job']",
      "main",
    ];

    for (const selector of selectors) {
      const element = document.querySelector(selector);
      if (element) {
        const text = element.textContent?.trim();
        if (text && text.length > 100) {
          return text;
        }
      }
    }

    // Fallback: use the main content
    const mainContent = document.querySelector("main");
    if (mainContent) {
      return mainContent.textContent?.trim() || "";
    }

    return document.body?.innerText?.trim() || "";
  } catch {
    return "";
  }
}

/**
 * Extract the source from the URL
 */
function extractSource(url: string): string | null {
  try {
    if (/naukri\.com/.test(url)) return "Naukri";
    if (/linkedin\.com\/jobs/.test(url)) return "LinkedIn";
    if (/indeed\.com/.test(url)) return "Indeed";
    if (/glassdoor\.com/.test(url)) return "Glassdoor";
    if (/foundit\.in/.test(url)) return "Foundit";
    if (/wellfound\.com/.test(url)) return "Wellfound";
    if (/companycareers\.com/.test(url)) return "Company Careers";
    if (/jobs\.google/.test(url)) return "Google for Jobs";

    // Generic source for custom pages
    const domain = new URL(url).hostname;
    return domain;
  } catch {
    return null;
  }
}

/**
 * Filter and sort jobs
 */
export function filterJobs(
  jobs: any[],
  filters: {
    location?: string;
    title?: string;
    minSalary?: number;
    maxSalary?: number;
    minMatchScore?: number;
    source?: string;
    keyword?: string;
  }
): any[] {
  return jobs.filter((job) => {
    if (filters.location && !job.location?.toLowerCase()?.includes(filters.location.toLowerCase())) {
      return false;
    }
    if (filters.title && !job.title?.toLowerCase()?.includes(filters.title.toLowerCase())) {
      return false;
    }
    if (filters.minSalary && job.salary && parseFloat(job.salary.replace(/[^0-9.]/g, "")) < filters.minSalary) {
      return false;
    }
    if (filters.maxSalary && job.salary && parseFloat(job.salary.replace(/[^0-9.]/g, "")) > filters.maxSalary) {
      return false;
    }
    if (filters.minMatchScore && job.matchScore < filters.minMatchScore) {
      return false;
    }
    if (filters.source && job.source?.toLowerCase() !== filters.source.toLowerCase()) {
      return false;
    }
    if (filters.keyword && !job.title?.toLowerCase()?.includes(filters.keyword.toLowerCase())) {
      return false;
    }
    return true;
  });
}

/**
 * Sort jobs
 */
export function sortJobs(
  jobs: any[],
  sortBy: "matchScore" | "date" | "salary" | "title" = "matchScore",
  direction: "asc" | "desc" = "desc"
): any[] {
  const sorted = [...jobs];
  sorted.sort((a, b) => {
    const aVal = a[sortBy] || 0;
    const bVal = b[sortBy] || 0;
    const comparison = aVal < bVal ? -1 : aVal > bVal ? 1 : 0;
    return direction === "asc" ? comparison : -comparison;
  });
  return sorted;
}

/**
 * Job metadata interface
 */
export interface JobMetadata {
  url: string;
  title: string;
  company: string;
  location: string;
  salary: string;
  description: string;
  source: string;
  detectedAt: string;
}

/**
 * Job data interface
 */
export interface JobData extends JobMetadata {
  matchScore?: number;
  jobId?: string;
  syncedAt?: string;
}
