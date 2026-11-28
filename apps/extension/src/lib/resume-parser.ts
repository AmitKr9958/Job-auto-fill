/**
 * Resume Parser — PDF/DOCX text extraction with section detection.
 * Runs in content script context (browser) or background (Node-like).
 */

export interface ParsedResume {
  rawText: string;
  sections: ResumeSection[];
  skills: string[];
  experience: ExperienceEntry[];
  education: EducationEntry[];
  contact: ContactInfo;
  summary: string;
}

export interface ResumeSection {
  heading: string;
  content: string;
  startIdx: number;
  endIdx: number;
}

export interface ExperienceEntry {
  title: string;
  company: string;
  location: string;
  startDate: string;
  endDate: string;
  description: string[];
  technologies: string[];
  achievements?: string[];
}

export interface EducationEntry {
  degree: string;
  institution: string;
  location: string;
  graduationDate: string;
  gpa?: string;
}

export interface ContactInfo {
  name?: string;
  email?: string;
  phone?: string;
  linkedin?: string;
  github?: string;
  portfolio?: string;
  location?: string;
}

/** Common section headings in resumes */
const SECTION_HEADINGS = [
  "experience", "employment", "work history", "professional experience",
  "education", "academic background", "qualifications",
  "skills", "technical skills", "core competencies", "technologies",
  "projects", "personal projects", "notable projects",
  "certifications", "certificates", "licenses",
  "summary", "profile", "objective", "professional summary",
  "achievements", "awards", "honors",
  "publications", "patents",
  "languages",
  "volunteer", "community",
];

/** Split text into sections by detecting headings */
export function splitIntoSections(text: string): ResumeSection[] {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const sections: ResumeSection[] = [];
  let currentHeading = "header";
  let currentContent: string[] = [];
  let startIdx = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lower = line.toLowerCase();
    const isHeading = SECTION_HEADINGS.some((h) => lower === h || lower.startsWith(h + " ")) ||
      (line.length < 50 && /^[A-Z][A-Za-z\s]+:?$/.test(line) && SECTION_HEADINGS.some((h) => lower.includes(h)));

    if (isHeading && currentContent.length > 0) {
      sections.push({
        heading: currentHeading,
        content: currentContent.join("\n"),
        startIdx,
        endIdx: i,
      });
      currentHeading = line;
      currentContent = [];
      startIdx = i;
    } else {
      currentContent.push(line);
    }
  }

  if (currentContent.length > 0) {
    sections.push({
      heading: currentHeading,
      content: currentContent.join("\n"),
      startIdx,
      endIdx: lines.length,
    });
  }

  return sections;
}

/** Extract contact information from header section */
export function extractContact(text: string): ContactInfo {
  const contact: ContactInfo = {};

  // Email
  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  if (emailMatch) contact.email = emailMatch[0];

  // Phone
  const phoneMatch = text.match(/(\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/);
  if (phoneMatch) contact.phone = phoneMatch[0];

  // LinkedIn
  const linkedinMatch = text.match(/linkedin\.com\/in\/[a-zA-Z0-9_-]+/i);
  if (linkedinMatch) contact.linkedin = "https://" + linkedinMatch[0];

  // GitHub
  const githubMatch = text.match(/github\.com\/[a-zA-Z0-9_-]+/i);
  if (githubMatch) contact.github = "https://" + githubMatch[0];

  // Portfolio
  const portfolioMatch = text.match(/https?:\/\/[a-zA-Z0-9.-]+\.(com|io|dev|app|me|tech)/i);
  if (portfolioMatch && !portfolioMatch[0].includes("linkedin") && !portfolioMatch[0].includes("github")) {
    contact.portfolio = portfolioMatch[0];
  }

  // Name — first non-empty line that looks like a name (2-3 words, capitalized)
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  for (const line of lines.slice(0, 5)) {
    if (/^[A-Z][a-z]+ [A-Z][a-z]+(?: [A-Z][a-z]+)?$/.test(line) && !line.includes("@") && !line.includes("http")) {
      contact.name = line;
      break;
    }
  }

  return contact;
}

/** Extract skills from skills section */
export function extractSkills(text: string): string[] {
  const skillsSection = splitIntoSections(text).find((s) =>
    /skills|competenc|technolog/i.test(s.heading)
  );
  const source = skillsSection?.content || text;

  // Split by common delimiters
  const tokens = source
    .split(/[,\n;|•●]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 1 && s.length < 50 && !/^\d+$/.test(s));

  // Deduplicate case-insensitively
  const seen = new Set<string>();
  return tokens.filter((s) => {
    const lower = s.toLowerCase();
    if (seen.has(lower)) return false;
    seen.add(lower);
    return true;
  });
}

/** Extract experience entries */
export function extractExperience(text: string): ExperienceEntry[] {
  const expSection = splitIntoSections(text).find((s) =>
    /experience|employment|work history/i.test(s.heading)
  );
  if (!expSection) return [];

  const content = expSection.content;
  const entries: ExperienceEntry[] = [];

  // Split by double newline or date patterns
  const blocks = content.split(/\n\s*\n/).filter((b) => b.trim().length > 20);

  for (const block of blocks) {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) continue;

    const entry: ExperienceEntry = {
      title: "",
      company: "",
      location: "",
      startDate: "",
      endDate: "",
      description: [],
      technologies: [],
    };

    // First line often has title + company
    const firstLine = lines[0];
    const titleCompany = firstLine.split(/[-|,]/).map((s) => s.trim());
    if (titleCompany.length >= 2) {
      entry.title = titleCompany[0];
      entry.company = titleCompany[1];
    } else {
      entry.title = firstLine;
    }

    // Look for dates in the block
    const dateMatches = block.matchAll(/(\d{1,2}\/\d{4}|\d{4})\s*[-–]\s*(\d{1,2}\/\d{4}|\d{4}|present|current)/gi);
    for (const m of dateMatches) {
      entry.startDate = m[1];
      entry.endDate = m[2];
      break;
    }

    // Description lines (rest of block)
    for (let i = 1; i < lines.length; i++) {
      if (!/^\d{1,2}\/\d{4}/.test(lines[i]) && !lines[i].includes("@")) {
        entry.description.push(lines[i]);
      }
    }

    // Extract technologies from description
    const techKeywords = [
      "python", "java", "javascript", "typescript", "react", "angular", "vue", "node",
      "sql", "postgresql", "mysql", "mongodb", "redis", "aws", "azure", "gcp",
      "docker", "kubernetes", "terraform", "ansible", "ci/cd", "jenkins", "gitlab",
      "power bi", "tableau", "looker", "databricks", "spark", "kafka", "airflow",
      "machine learning", "tensorflow", "pytorch", "pandas", "numpy",
    ];
    const fullText = block.toLowerCase();
    entry.technologies = techKeywords.filter((t) => fullText.includes(t));

    entries.push(entry);
  }

  return entries;
}

/** Extract education entries */
export function extractEducation(text: string): EducationEntry[] {
  const eduSection = splitIntoSections(text).find((s) =>
    /education|academic|qualification/i.test(s.heading)
  );
  if (!eduSection) return [];

  const entries: EducationEntry[] = [];
  const blocks = eduSection.content.split(/\n\s*\n/).filter((b) => b.trim().length > 10);

  for (const block of blocks) {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;

    const entry: EducationEntry = {
      degree: lines[0],
      institution: "",
      location: "",
      graduationDate: "",
    };

    for (let i = 1; i < lines.length; i++) {
      if (/university|college|institute|school/i.test(lines[i])) {
        entry.institution = lines[i];
      } else if (/\d{4}/.test(lines[i]) && !entry.graduationDate) {
        entry.graduationDate = lines[i].match(/\d{4}/)?.[0] || "";
      } else if (!entry.location) {
        entry.location = lines[i];
      }
    }

    entries.push(entry);
  }

  return entries;
}

/** Main parse function — works with raw text from PDF/DOCX */
export function parseResume(text: string): ParsedResume {
  const sections = splitIntoSections(text);
  const contact = extractContact(text);
  const skills = extractSkills(text);
  const experience = extractExperience(text);
  const education = extractEducation(text);

  // Summary from profile/summary section
  const summarySection = sections.find((s) => /summary|profile|objective/i.test(s.heading));
  const summary = summarySection?.content || sections[0]?.content?.slice(0, 500) || "";

  return {
    rawText: text,
    sections,
    skills,
    experience,
    education,
    contact,
    summary,
  };
}

/** Parse PDF file (browser context) */
export async function parsePDF(file: File): Promise<string> {
  // Dynamic import to avoid SSR issues
  const pdfjsLib = await import("pdfjs-dist");
  const workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;

  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  let fullText = "";

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const pageText = content.items.map((item: any) => item.str).join(" ");
    fullText += pageText + "\n";
  }

  return fullText;
}

/** Parse DOCX file (browser context) */
export async function parseDOCX(file: File): Promise<string> {
  const mammoth = await import("mammoth");
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  return result.value;
}

/** Auto-detect file type and parse */
export async function parseResumeFile(file: File): Promise<ParsedResume> {
  let text = "";
  if (file.type === "application/pdf" || file.name.endsWith(".pdf")) {
    text = await parsePDF(file);
  } else if (
    file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    file.name.endsWith(".docx")
  ) {
    text = await parseDOCX(file);
  } else {
    throw new Error("Unsupported file type. Use PDF or DOCX.");
  }
  return parseResume(text);
}