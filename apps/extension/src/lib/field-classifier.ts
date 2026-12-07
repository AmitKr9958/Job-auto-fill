/**
 * Weighted semantic field classification.
 * Deterministic signals first; AI is an optional fallback for ambiguous fields.
 */

export type SemanticType =
  | "firstName" | "lastName" | "fullName" | "email" | "phone"
  | "address" | "city" | "state" | "country" | "postalCode"
  | "currentCompany" | "previousCompany" | "currentDesignation" | "jobTitle"
  | "totalExperience" | "relevantExperience" | "employmentDates"
  | "currentSalary" | "expectedSalary" | "currency" | "noticePeriod" | "joiningDate"
  | "degree" | "university" | "graduationYear" | "specialization"
  | "technicalSkills" | "softSkills" | "certifications" | "programmingLanguages" | "tools"
  | "linkedIn" | "github" | "portfolio" | "website"
  | "whyInterested" | "whyHireYou" | "describeExperience" | "technologyExperience"
  | "leadership" | "workAuthorization" | "relocation" | "resume" | "other";

export type Category = "identity" | "location" | "professional" | "compensation" | "education" | "skills" | "online" | "screening" | "other";

export interface FieldSignals {
  label?: string;
  ariaLabel?: string;
  name?: string;
  id?: string;
  placeholder?: string;
  autocomplete?: string;
  nearbyText?: string;
  formContext?: string;
  type?: string;
}

export interface Classification {
  semantic: SemanticType;
  category: Category;
  confidence: number;
  source: string;
  needsApproval: boolean;
}

interface Rule { type: SemanticType; pattern: RegExp; }

const RULES: Rule[] = [
  { type: "firstName", pattern: /\b(first\s*name|firstname|given\s*name|fname)\b/i },
  { type: "lastName", pattern: /\b(last\s*name|lastname|surname|family\s*name|lname)\b/i },
  { type: "fullName", pattern: /\b(full\s*name|fullname|candidate\s*name|your\s*name|applicant\s*name)\b/i },
  { type: "email", pattern: /\b(e-?mail|email\s*address)\b/i },
  { type: "phone", pattern: /\b(phone|mobile|contact\s*number|telephone|cell)\b/i },
  { type: "address", pattern: /\b(address|street)\b/i },
  { type: "city", pattern: /\b(city|town)\b/i },
  { type: "state", pattern: /\b(state|province|region)\b/i },
  { type: "country", pattern: /\b(country|nationality)\b/i },
  { type: "postalCode", pattern: /\b(zip|postal\s*code|postcode|pin\s*code)\b/i },
  { type: "currentCompany", pattern: /\b(current\s*(company|employer)|present\s*employer|company\s*name|employer)\b/i },
  { type: "previousCompany", pattern: /\b(previous\s*(company|employer)|last\s*employer|past\s*company)\b/i },
  { type: "currentDesignation", pattern: /\b(current\s*(designation|title|position)|present\s*(designation|title)|designation|job\s*title)\b/i },
  { type: "jobTitle", pattern: /\b(job\s*title|role\s*title|position\s*title|applied\s*(for|role))\b/i },
  { type: "totalExperience", pattern: /\b(total\s*(experience|years)|years\s*of\s*experience|overall\s*experience|experience\s*in\s*years)\b/i },
  { type: "relevantExperience", pattern: /\b(relevant\s*(experience|years)|related\s*experience|domain\s*experience)\b/i },
  { type: "employmentDates", pattern: /\b(employment\s*dates?|from\s*date|to\s*date|start\s*date|end\s*date|duration)\b/i },
  { type: "currentSalary", pattern: /\b(current\s*(salary|ctc|compensation)|present\s*salary)\b/i },
  { type: "expectedSalary", pattern: /\b(expected\s*(salary|ctc|compensation)|salary\s*expectation|desired\s*(salary|compensation)|expected\s*pay)\b/i },
  { type: "currency", pattern: /\b(currency|pay\s*currency)\b/i },
  { type: "noticePeriod", pattern: /\b(notice\s*period|notice\s*days|joining\s*timeline)\b/i },
  { type: "joiningDate", pattern: /\b(joining\s*date|available\s*from|start\s*date)\b/i },
  { type: "degree", pattern: /\b(degree|qualification|highest\s*education|education\s*level)\b/i },
  { type: "university", pattern: /\b(university|college|institute|school\s*name)\b/i },
  { type: "graduationYear", pattern: /\b(graduation\s*year|passed\s*out|year\s*of\s*passing)\b/i },
  { type: "specialization", pattern: /\b(speciali[sz]ation|major|field\s*of\s*study)\b/i },
  { type: "technicalSkills", pattern: /\b(technical\s*skills|core\s*skills|skills)\b/i },
  { type: "softSkills", pattern: /\b(soft\s*skills|interpersonal\s*skills)\b/i },
  { type: "certifications", pattern: /\b(certifications?|certificates?)\b/i },
  { type: "programmingLanguages", pattern: /\b(programming\s*languages?|languages\s*known)\b/i },
  { type: "tools", pattern: /\b(tools?|software\s*proficiency|technologies)\b/i },
  { type: "linkedIn", pattern: /\b(linkedin|linked\s*in)\b/i },
  { type: "github", pattern: /\b(github|gitlab|bitbucket)\b/i },
  { type: "portfolio", pattern: /\b(portfolio|behance|dribbble)\b/i },
  { type: "website", pattern: /\b(personal\s*website|website|homepage|url)\b/i },
  { type: "whyInterested", pattern: /\b(why\s*are\s*you\s*interested|why\s*do\s*you\s*want|motivation|why\s*this\s*(role|company))\b/i },
  { type: "whyHireYou", pattern: /\b(why\s*should\s*we\s*hire|why\s*hire\s*you|what\s*makes\s*you)\b/i },
  { type: "describeExperience", pattern: /\b(describe\s*your\s*experience|tell\s*us\s*about\s*your\s*experience|summarize\s*your\s*experience)\b/i },
  { type: "technologyExperience", pattern: /\b(experience\s*with\s*(power\s*bi|sql|azure|fabric|dax|python)|technology\s*experience|tool\s*experience)\b/i },
  { type: "leadership", pattern: /\b(leadership|led\s*a\s*team|team\s*lead|mentor(ed|ing)?)\b/i },
  { type: "workAuthorization", pattern: /\b(work[.\s_-]*authori[sz]ation|authorized[.\s_-]*to[.\s_-]*work|work[.\s_-]*permit|visa[.\s_-]*status|right[.\s_-]*to[.\s_-]*work)\b/i },
  { type: "relocation", pattern: /\b(relocat(e|ion)|willing\s*to\s*move|open\s*to\s*relocation)\b/i },
  { type: "resume", pattern: /\b(resume|cv|curriculum\s*vitae|upload\s*(file|resume|cv))\b/i },
];

const CATEGORY: Record<SemanticType, Category> = {
  firstName: "identity", lastName: "identity", fullName: "identity", email: "identity", phone: "identity",
  address: "location", city: "location", state: "location", country: "location", postalCode: "location",
  currentCompany: "professional", previousCompany: "professional", currentDesignation: "professional",
  jobTitle: "professional", totalExperience: "professional", relevantExperience: "professional", employmentDates: "professional",
  currentSalary: "compensation", expectedSalary: "compensation", currency: "compensation", noticePeriod: "compensation", joiningDate: "compensation",
  degree: "education", university: "education", graduationYear: "education", specialization: "education",
  technicalSkills: "skills", softSkills: "skills", certifications: "skills", programmingLanguages: "skills", tools: "skills",
  linkedIn: "online", github: "online", portfolio: "online", website: "online",
  whyInterested: "screening", whyHireYou: "screening", describeExperience: "screening",
  technologyExperience: "screening", leadership: "screening", workAuthorization: "screening", relocation: "screening",
  resume: "other", other: "other",
};

const WEIGHTS: Record<string, number> = {
  label: 6, ariaLabel: 5, name: 4, id: 3, placeholder: 3, autocomplete: 5, nearbyText: 1, formContext: 1,
};

export function classifyField(signals: FieldSignals): Classification {
  if (signals?.type === "file") {
    return { semantic: "resume", category: "other", confidence: 0.9, source: "type", needsApproval: true };
  }
  const scores: Record<string, number> = {};
  const sources: Record<string, string> = {};
  for (const [signal, weight] of Object.entries(WEIGHTS)) {
    const value = String(signals?.[signal as keyof FieldSignals] || "");
    if (!value) continue;
    for (const rule of RULES) {
      if (rule.pattern.test(value)) {
        scores[rule.type] = (scores[rule.type] || 0) + weight;
        sources[rule.type] = signal;
      }
    }
  }
  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  if (!ranked.length || ranked[0][1] < 4) {
    return { semantic: "other", category: "other", confidence: ranked[0] ? Math.min(0.49, ranked[0][1] / 12) : 0, source: sources[ranked[0]?.[0]] || "none", needsApproval: true };
  }
  const [semantic, score] = ranked[0] as [SemanticType, number];
  const total = ranked.reduce((s, r) => s + r[1], 0);
  const sensitive = signals.type === "password" || isSensitiveField(signals) || semantic === "workAuthorization";
  return {
    semantic,
    category: CATEGORY[semantic],
    confidence: Math.min(1, Math.round((score / total) * 100) / 100 + (score >= 6 ? 0.1 : 0)),
    source: sources[semantic] || "unknown",
    needsApproval: sensitive || score < 8,
  };
}

const ALIASES: Partial<Record<SemanticType, string[]>> = {
  fullName: ["fullName", "name", "candidateName"],
  firstName: ["firstName", "first_name"],
  lastName: ["lastName", "last_name", "surname"],
  email: ["email", "emailAddress", "email_address"],
  phone: ["phone", "mobile", "phoneNumber", "phone_number"],
  city: ["city", "location"],
  country: ["country"],
  currentCompany: ["currentCompany", "company", "currentEmployer"],
  currentDesignation: ["currentDesignation", "designation", "headline", "currentTitle"],
  totalExperience: ["totalExperience", "experienceYears"],
  relevantExperience: ["relevantExperience"],
  degree: ["education", "degree"],
  university: ["university", "college"],
  technicalSkills: ["technicalSkills", "skills"],
  certifications: ["certifications"],
  linkedIn: ["linkedInUrl", "linkedin", "linkedIn"],
  github: ["github", "githubUrl"],
  portfolio: ["portfolio", "portfolioUrl"],
  website: ["website", "personalWebsite"],
  expectedSalary: ["expectedSalary", "salaryExpectation"],
  noticePeriod: ["noticePeriod"],
  workAuthorization: ["workAuthorization", "workAuthorized"],
  relocation: ["relocation", "willingToRelocate"],
  whyInterested: ["whyInterested", "motivation"],
  whyHireYou: ["whyHireYou"],
};

export interface ProfileValue { value: any; source: string; }

/** Read a value from the central profile using semantic aliases. */
export function valueForProfile(profile: any, semantic: SemanticType): ProfileValue | null {
  if (!profile || semantic === "other") return null;
  if (semantic === "resume") {
    const resumeTitle =
      profile.resumeTitle ||
      profile.masterResumeTitle ||
      (Array.isArray(profile.resumes) && profile.resumes[0]?.title) ||
      "manual-file-picker";
    return { value: String(resumeTitle), source: "profile.resume" };
  }
  const keys = ALIASES[semantic] || [semantic];
  for (const key of keys) {
    if (profile[key] !== undefined && profile[key] !== null && profile[key] !== "") {
      return { value: profile[key], source: `profile.${key}` };
    }
  }
  // Approved reusable answers are keyed by semantic type.
  const answers = profile.approvedAnswers || {};
  if (answers[semantic]) return { value: answers[semantic], source: `approvedAnswers.${semantic}` };
  return null;
}

export function validateValue(semantic: SemanticType, value: any): boolean {
  const s = String(value ?? "").trim();
  if (!s) return false;
  if (semantic === "email") return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
  if (semantic === "phone") return /[0-9]{7,}/.test(s.replace(/\D/g, ""));
  if (["totalExperience", "relevantExperience", "graduationYear", "expectedSalary", "currentSalary"].includes(semantic)) return /-?\d+(\.\d+)?/.test(s);
  if (["linkedIn", "github", "portfolio", "website"].includes(semantic)) return /^https?:\/\//i.test(s);
  return true;
}

/** True for fields that must never be filled without explicit user review and action. */
export function isSensitiveField(signals: string | FieldSignals): boolean {
  const haystack =
    typeof signals === "string"
      ? signals.toLowerCase()
      : [
          signals.type,
          signals.name,
          signals.id,
          signals.label,
          signals.ariaLabel,
          signals.placeholder,
          signals.autocomplete,
          signals.nearbyText,
        ]
          .join(" ")
          .toLowerCase();
  return /password|otp|one[.\s_-]*time|verification[.\s_-]*code|security[.\s_-]*question|maiden[.\s_-]*name|cvv|cvc|card[.\s_-]*number|bank[.\s_-]*account|routing[.\s_-]*number|iban|ssn|social[.\s_-]*security|passport|aadhaar|pan[.\s_-]*number|national[.\s_-]*id|tax[.\s_-]*id|tax[.\s_-]*file|driver.?s?[.\s_-]*license|health|medical|date[.\s_-]*of[.\s_-]*birth|birthdate|\bbday\b|\bdob\b|gender|ethnicity|race|religion|disability|veteran|equal[.\s_-]*opportunity|eeo|sexual[.\s_-]*orientation|work[.\s_-]*authori[sz]ation|workauthori[sz]ation|authorized[.\s_-]*to[.\s_-]*work|visa[.\s_-]*status|immigration|sponsorship|right[.\s_-]*to[.\s_-]*work|citizenship|veteranstatus|disabilitystatus|expected[.\s_-]*salary|current[.\s_-]*salary|compensation/.test(
    haystack
  );
}
