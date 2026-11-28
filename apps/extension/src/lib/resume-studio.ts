/**
 * Resume Studio adapter — bridges the v2 CandidateProfile + raw job description
 * to the existing, untouched resume-generator.ts engine. No new AI engine:
 * all generation delegates to the existing functions that use ai-router.
 *
 * Additive module for the v2.1 dashboard repair.
 */
import type { CandidateProfile } from "./profile-manager";
import type { ParsedResume, ExperienceEntry } from "./resume-parser";
import type { JobContext, CoverLetter, OptimizedExperience } from "./resume-generator";
import {
  extractJobKeywords, calculateATSScore, generateCoverLetter,
  generateProfessionalSummary, optimizeExperienceBullets, categorizeSkills,
} from "./resume-generator";

/** Convert a verified v2 CandidateProfile into the ParsedResume shape the
 * existing engine expects. Only copies facts already in the profile — never
 * invents experience, skills, education or achievements. */
export function profileToParsedResume(profile: CandidateProfile): ParsedResume {
  const p: any = profile || {};
  const personal = p.personal || {};
  const contact = p.contact || {};
  const name = [personal.firstName, personal.lastName].filter(Boolean).join(" ").trim();

  const skills: string[] = (p.skills || [])
    .map((s: any) => (typeof s === "string" ? s : s?.name))
    .filter((s: any) => typeof s === "string" && s.trim())
    .map((s: string) => s.trim());

  const experience = (p.experience || []).map((e: any) => ({
    title: e.title || "",
    company: e.company || "",
    location: e.location || "",
    startDate: e.startDate || "",
    endDate: e.endDate || "",
    description: Array.isArray(e.description) ? e.description.slice() : [],
    technologies: Array.isArray(e.technologies) ? e.technologies.slice() : [],
    achievements: Array.isArray(e.achievements) ? e.achievements.slice() : [],
  }));

  const education = (p.education || []).map((e: any) => ({
    degree: [e.degree, e.field].filter(Boolean).join(" ").trim(),
    institution: e.institution || "",
    location: e.location || "",
    graduationDate: e.graduationDate || "",
    gpa: e.gpa || "",
  }));

  return {
    rawText: "",
    sections: [],
    skills,
    experience,
    education,
    contact: {
      name,
      email: contact.email || "",
      phone: contact.phone || "",
      location: personal.location || "",
      linkedin: contact.linkedin || "",
      github: contact.github || "",
      portfolio: contact.portfolio || "",
    },
    summary: p.professionalSummary || personal.headline || "",
  };
}

/** Build a JobContext from a pasted description. Title/company are optional
 * and only used when the user supplied them — no fabrication. */
export function descriptionToJobContext(description: string, opts: {
  title?: string; company?: string; location?: string; salaryRange?: string;
} = {}): JobContext {
  const text = String(description || "").trim();
  const keywords = extractJobKeywords({ title: opts.title || "", company: opts.company || "", description: text, requiredSkills: [], preferredSkills: [] });
  return {
    title: opts.title || "",
    company: opts.company || "",
    description: text,
    requiredSkills: keywords.required || [],
    preferredSkills: keywords.preferred || [],
    location: opts.location,
    salaryRange: opts.salaryRange,
  };
}

export interface OptimizationResult {
  atsScore: number;
  matchedKeywords: string[];
  missingKeywords: string[];
  professionalSummary: string;
  optimizedExperience: Array<OptimizedExperience | ExperienceEntry>;
  skills: ReturnType<typeof categorizeSkills>;
  changes: string[];
  usedProfileFacts: boolean;
}

/**
 * Job-specific optimization using the existing engine functions.
 * AI calls are optional: with `useAI=false` the result is deterministic and
 * grounded only in profile facts + job keywords (works without any provider).
 */
export async function optimizeResumeForJob(
  profile: CandidateProfile,
  description: string,
  opts: { title?: string; company?: string; useAI?: boolean } = {},
): Promise<OptimizationResult> {
  const resume = profileToParsedResume(profile);
  const job = descriptionToJobContext(description, opts);
  const ats = calculateATSScore(resume, job);

  const changes: string[] = [];
  if (ats.matched.length) changes.push(`Aligned ${ats.matched.length} keyword(s) already present in your verified profile: ${ats.matched.slice(0, 8).join(", ")}.`);
  if (ats.missing.length) changes.push(`${ats.missing.length} job keyword(s) are missing from your profile and were NOT added: ${ats.missing.slice(0, 8).join(", ")}.`);

  let summary = resume.summary;
  let experience: Array<OptimizedExperience | ExperienceEntry> = resume.experience;
  if (opts.useAI === true) {
    // Existing AI-backed functions; they only rewrite verified input facts.
    summary = await generateProfessionalSummary(resume, job);
    experience = await optimizeExperienceBullets(resume.experience, job);
    changes.push("Professional summary and experience bullets were rephrased by AI using only your verified profile facts.");
  } else {
    changes.push("AI rewriting was not requested; summary and experience are your original verified text.");
  }

  return {
    atsScore: ats.score,
    matchedKeywords: ats.matched,
    missingKeywords: ats.missing,
    professionalSummary: summary,
    optimizedExperience: experience,
    skills: categorizeSkills(resume.skills),
    changes,
    usedProfileFacts: true,
  };
}

/** Cover letter via the existing generateCoverLetter() — no duplicate engine.
 * `useAI=false` produces an evidence-only draft from verified profile facts. */
export async function createCoverLetter(
  profile: CandidateProfile,
  description: string,
  opts: { title?: string; company?: string; tone?: CoverLetter["tone"]; useAI?: boolean } = {},
): Promise<CoverLetter> {
  const resume = profileToParsedResume(profile);
  const job = descriptionToJobContext(description, opts);
  if (opts.useAI === true) {
    return generateCoverLetter(resume, job, opts.tone || "professional");
  }
  // Deterministic, grounded fallback: no invented achievements or skills.
  const skills = resume.skills.slice(0, 8).join(", ") || "the skills listed in your verified profile";
  const current = resume.experience[0];
  const role = current?.title ? `${current.title}${current.company ? ` at ${current.company}` : ""}` : "your current role";
  const content = [
    `Dear Hiring Team,`,
    ``,
    `I am applying for the ${job.title || "position"} role${job.company ? ` at ${job.company}` : ""}. My verified background includes ${role}, with skills in ${skills}.`,
    ``,
    `I would welcome the opportunity to discuss how my experience aligns with your requirements.`,
    ``,
    `Sincerely,`,
    resume.contact.name || "[Your Name]",
  ].join("\n");
  return { content, tone: opts.tone || "professional", wordCount: content.split(/\s+/).filter(Boolean).length };
}
