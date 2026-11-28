/**
 * AI JobPilot Pro 2.0 — shared contracts.
 * Additive only. v1 modules are untouched.
 */

export type MatchCategory = 'excellent' | 'strong' | 'possible' | 'low';

export interface ScoringWeights {
  title: number;
  requiredSkills: number;
  preferredSkills: number;
  experience: number;
  industry: number;
  education: number;
  location: number;
  salary: number;
  seniority: number;
  technical: number;
  leadership: number;
  resumeKeywords: number;
}

export interface FactorScore {
  factor: keyof ScoringWeights;
  label: string;
  score: number;       // 0..100 for this factor
  weight: number;      // effective weight
  weighted: number;    // score * weight
  evidence: string;    // human-readable, grounded in job/profile data
}

export interface MatchResult {
  score: number;               // 0..100
  category: MatchCategory;
  factors: FactorScore[];
  matchingSkills: string[];
  missingSkills: string[];
  experienceGaps: string[];
  reasonsToApply: string[];
  reasonsToAvoid: string[];
  recommendedResumeVersion: string | null;
  applicationDifficulty: 'unknown' | 'easy' | 'moderate' | 'hard';
  explain(): string;
}

export interface SavedSearch {
  id: string;
  name: string;
  query: SearchQuery;
  createdAt: string;
  updatedAt: string;
  schedule: { enabled: boolean; intervalHours: number; nextRun: string | null };
  runHistory: { runAt: string; jobCount: number; newCount: number }[];
}

export interface SearchQuery {
  titles: string[];
  skills: string[];
  location?: string;
  company?: string;
  minSalary?: number;
  maxSalary?: number;
  minExperience?: number;
  postedWithinDays?: number;
  workMode?: 'remote' | 'hybrid' | 'onsite' | 'any';
  employmentType?: string;
  sources: string[];
}

export interface DiscoveredJob {
  id: string;                    // stable dedupe key
  title: string;
  company: string;
  url: string;
  source: string;                // adapter id or 'manual-import'
  sourceLabel: string;
  location?: string;
  salary?: string;
  description: string;
  postedAt?: string;
  deadline?: string;
  workMode?: 'remote' | 'hybrid' | 'onsite' | 'unknown';
  employmentType?: string;
  directCompanyApply: boolean;
  verifiedCompanyPage?: string;  // only when evidenced
  expired: boolean;
  discoveredAt: string;
}

export interface SourceCapability {
  id: string;
  label: string;
  mode: 'permitted-automation' | 'user-assisted-import' | 'company-page';
  requiresAuth: boolean;
  respectsRobots: boolean;
  notes: string;
}

export interface CompanyIntel {
  name: string;
  careerPage: string | null;
  careerPageVerified: boolean;
  industry: string | null;
  location: string | null;
  department: string | null;
  openRoles: DiscoveredJob[];
  recruiter: null;               // never invented by design
  evidence: string[];
}

export interface WatchedCompany {
  name: string;
  addedAt: string;
  lastSeenRoleIds: string[];
  newRoleIds: string[];
}

export interface AssistantIntent {
  intent: string;
  confidence: number;
  params: Record<string, string>;
  grounded: boolean;             // true if answer uses only local verified data
}

export interface Analytics {
  totalApplications: number;
  byStatus: Record<string, number>;
  conversion: { from: string; to: string; rate: number }[];
  weeklyActivity: { week: string; applied: number }[];
  responseRate: number;
  topSources: { source: string; count: number }[];
}
