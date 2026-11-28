/**
 * Application Tracker — track job applications with status, history, duplicates prevention.
 */

import { getStorage, setStorage, STORAGE_KEYS } from "./storage";

export type ApplicationStatus =
  | "prepared"
  | "autofilled"
  | "awaiting_approval"
  | "submitted"
  | "submission_confirmed"
  | "submission_unknown"
  | "failed"
  | "withdrawn"
  | "interview_scheduled"
  | "offer_received"
  | "rejected";

export interface ApplicationRecord {
  id: string;
  job: JobInfo;
  resume: ResumeReference;
  coverLetter?: string;
  status: ApplicationStatus;
  statusHistory: StatusTransition[];
  submittedAt?: string;
  confirmedAt?: string;
  submissionReference?: string;
  portalUrl?: string;
  notes: string[];
  followUpDates: FollowUpDate[];
  interviewDetails?: InterviewDetails;
  offerDetails?: OfferDetails;
  createdAt: string;
  updatedAt: string;
}

export interface JobInfo {
  title: string;
  company: string;
  location: string;
  url: string;
  source: string;
  description: string;
  salaryRange?: string;
  matchScore?: number;
  postedDate?: string;
}

export interface ResumeReference {
  id: string;
  title: string;
  isMaster: boolean;
  atsScore?: number;
}

export interface StatusTransition {
  from: ApplicationStatus;
  to: ApplicationStatus;
  timestamp: string;
  note?: string;
}

export interface FollowUpDate {
  id: string;
  date: string; // ISO date
  type: "follow_up" | "interview" | "decision" | "custom";
  description: string;
  completed: boolean;
}

export interface InterviewDetails {
  rounds: InterviewRound[];
  nextRound?: InterviewRound;
  overallFeedback?: string;
}

export interface InterviewRound {
  id: string;
  type: "phone" | "video" | "onsite" | "technical" | "behavioral" | "hr" | "final";
  scheduledAt: string;
  durationMinutes?: number;
  interviewers: Interviewer[];
  status: "scheduled" | "completed" | "cancelled" | "rescheduled";
  feedback?: string;
  questionsAsked?: string[];
}

export interface Interviewer {
  name: string;
  role: string;
  email?: string;
}

export interface OfferDetails {
  baseSalary: number;
  currency: string;
  bonus?: number;
  equity?: string;
  benefits: string[];
  startDate?: string;
  expiresAt?: string;
  status: "pending" | "accepted" | "declined" | "negotiating";
}

const APPLICATIONS_KEY = "applications";

/** Get all applications */
export async function getApplications(): Promise<ApplicationRecord[]> {
  return (await getStorage(APPLICATIONS_KEY, [])) as ApplicationRecord[];
}

/** Save all applications */
async function saveApplications(apps: ApplicationRecord[]): Promise<void> {
  await setStorage(APPLICATIONS_KEY, apps);
}

/** Check for duplicate application */
export async function isDuplicateApplication(jobUrl: string, jobTitle: string, company: string): Promise<ApplicationRecord | null> {
  const apps = await getApplications();

  // Exact URL match
  const urlMatch = apps.find((a) => a.job.url === jobUrl);
  if (urlMatch) return urlMatch;

  // Fuzzy match: same company + similar title
  const titleLower = jobTitle.toLowerCase();
  const companyLower = company.toLowerCase();

  const fuzzyMatch = apps.find((a) => {
    const aTitleLower = a.job.title.toLowerCase();
    const aCompanyLower = a.job.company.toLowerCase();
    return (
      aCompanyLower === companyLower &&
      (aTitleLower === titleLower ||
        similarity(aTitleLower, titleLower) > 0.8)
    );
  });

  return fuzzyMatch || null;
}

function similarity(a: string, b: string): number {
  const longer = a.length > b.length ? a : b;
  const shorter = a.length > b.length ? b : a;
  if (longer.length === 0) return 1.0;
  const distance = levenshteinDistance(longer, shorter);
  return (longer.length - distance) / longer.length;
}

function levenshteinDistance(a: string, b: string): number {
  const matrix: number[][] = [];
  for (let i = 0; i <= b.length; i++) matrix[i] = [i];
  for (let j = 0; j <= a.length; j++) matrix[0][j] = j;

  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j] + 1
        );
      }
    }
  }
  return matrix[b.length][a.length];
}

/** Create a new application record */
export async function createApplication(
  job: JobInfo,
  resume: ResumeReference,
  coverLetter?: string,
  portalUrl?: string
): Promise<ApplicationRecord> {
  const apps = await getApplications();

  // Check duplicate
  const duplicate = await isDuplicateApplication(job.url, job.title, job.company);
  if (duplicate) {
    throw new Error(`Duplicate application detected: ${duplicate.job.title} at ${duplicate.job.company}`);
  }

  const now = new Date().toISOString();
  const app: ApplicationRecord = {
    id: crypto.randomUUID(),
    job,
    resume,
    coverLetter,
    status: "prepared",
    statusHistory: [{ from: "prepared", to: "prepared", timestamp: now }],
    portalUrl,
    notes: [],
    followUpDates: [],
    createdAt: now,
    updatedAt: now,
  };

  apps.unshift(app);
  await saveApplications(apps);
  return app;
}

/** Update application status */
export async function updateApplicationStatus(
  id: string,
  newStatus: ApplicationStatus,
  note?: string
): Promise<ApplicationRecord | null> {
  const apps = await getApplications();
  const idx = apps.findIndex((a) => a.id === id);
  if (idx === -1) return null;

  const app = apps[idx];
  const oldStatus = app.status;
  if (oldStatus === newStatus) return app;

  const now = new Date().toISOString();
  app.status = newStatus;
  app.statusHistory.push({ from: oldStatus, to: newStatus, timestamp: now, note });
  app.updatedAt = now;

  if (newStatus === "submitted") app.submittedAt = now;
  if (newStatus === "submission_confirmed") app.confirmedAt = now;

  await saveApplications(apps);
  return app;
}

/** Add note to application */
export async function addApplicationNote(id: string, note: string): Promise<ApplicationRecord | null> {
  const apps = await getApplications();
  const idx = apps.findIndex((a) => a.id === id);
  if (idx === -1) return null;

  apps[idx].notes.push(`${new Date().toISOString()}: ${note}`);
  apps[idx].updatedAt = new Date().toISOString();
  await saveApplications(apps);
  return apps[idx];
}

/** Add follow-up date */
export async function addFollowUp(
  id: string,
  date: string,
  type: FollowUpDate["type"],
  description: string
): Promise<ApplicationRecord | null> {
  const apps = await getApplications();
  const idx = apps.findIndex((a) => a.id === id);
  if (idx === -1) return null;

  const followUp: FollowUpDate = {
    id: crypto.randomUUID(),
    date,
    type,
    description,
    completed: false,
  };

  apps[idx].followUpDates.push(followUp);
  apps[idx].updatedAt = new Date().toISOString();
  await saveApplications(apps);
  return apps[idx];
}

/** Mark follow-up complete */
export async function completeFollowUp(id: string, followUpId: string): Promise<ApplicationRecord | null> {
  const apps = await getApplications();
  const idx = apps.findIndex((a) => a.id === id);
  if (idx === -1) return null;

  const fIdx = apps[idx].followUpDates.findIndex((f) => f.id === followUpId);
  if (fIdx === -1) return null;

  apps[idx].followUpDates[fIdx].completed = true;
  apps[idx].updatedAt = new Date().toISOString();
  await saveApplications(apps);
  return apps[idx];
}

/** Add interview round */
export async function addInterviewRound(
  id: string,
  round: Omit<InterviewRound, "id">
): Promise<ApplicationRecord | null> {
  const apps = await getApplications();
  const idx = apps.findIndex((a) => a.id === id);
  if (idx === -1) return null;

  if (!apps[idx].interviewDetails) {
    apps[idx].interviewDetails = { rounds: [] };
  }

  const newRound: InterviewRound = { ...round, id: crypto.randomUUID() };
  apps[idx].interviewDetails!.rounds.push(newRound);
  apps[idx].interviewDetails!.nextRound = newRound;
  apps[idx].updatedAt = new Date().toISOString();
  await saveApplications(apps);
  return apps[idx];
}

/** Update interview round */
export async function updateInterviewRound(
  id: string,
  roundId: string,
  updates: Partial<InterviewRound>
): Promise<ApplicationRecord | null> {
  const apps = await getApplications();
  const idx = apps.findIndex((a) => a.id === id);
  if (idx === -1 || !apps[idx].interviewDetails) return null;

  const rIdx = apps[idx].interviewDetails!.rounds.findIndex((r) => r.id === roundId);
  if (rIdx === -1) return null;

  apps[idx].interviewDetails!.rounds[rIdx] = { ...apps[idx].interviewDetails!.rounds[rIdx], ...updates };
  if (updates.status === "completed") {
    const next = apps[idx].interviewDetails!.rounds.find((r) => r.status === "scheduled");
    apps[idx].interviewDetails!.nextRound = next;
  }
  apps[idx].updatedAt = new Date().toISOString();
  await saveApplications(apps);
  return apps[idx];
}

/** Set offer details */
export async function setOfferDetails(
  id: string,
  offer: Omit<OfferDetails, "status"> & { status: OfferDetails["status"] }
): Promise<ApplicationRecord | null> {
  const apps = await getApplications();
  const idx = apps.findIndex((a) => a.id === id);
  if (idx === -1) return null;

  apps[idx].offerDetails = { ...offer, status: offer.status || "pending" };
  if (offer.status === "accepted") {
    apps[idx].status = "offer_received";
  }
  apps[idx].updatedAt = new Date().toISOString();
  await saveApplications(apps);
  return apps[idx];
}

/** Get application by ID */
export async function getApplication(id: string): Promise<ApplicationRecord | null> {
  const apps = await getApplications();
  return apps.find((a) => a.id === id) || null;
}

/** Get applications by status */
export async function getApplicationsByStatus(status: ApplicationStatus): Promise<ApplicationRecord[]> {
  const apps = await getApplications();
  return apps.filter((a) => a.status === status);
}

/** Get upcoming follow-ups */
export async function getUpcomingFollowUps(days = 7): Promise<(ApplicationRecord & { followUp: FollowUpDate })[]> {
  const apps = await getApplications();
  const now = new Date();
  const cutoff = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

  const results: (ApplicationRecord & { followUp: FollowUpDate })[] = [];

  for (const app of apps) {
    for (const fu of app.followUpDates) {
      if (!fu.completed) {
        const fuDate = new Date(fu.date);
        if (fuDate >= now && fuDate <= cutoff) {
          results.push({ ...app, followUp: fu });
        }
      }
    }
  }

  results.sort((a, b) => new Date(a.followUp.date).getTime() - new Date(b.followUp.date).getTime());
  return results;
}

/** Get application statistics */
export async function getApplicationStats(): Promise<{
  total: number;
  byStatus: Record<ApplicationStatus, number>;
  thisMonth: number;
  interviewCount: number;
  offerCount: number;
  responseRate: number;
}> {
  const apps = await getApplications();
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  const byStatus: Record<ApplicationStatus, number> = {} as any;
  for (const status of [
    "prepared",
    "autofilled",
    "awaiting_approval",
    "submitted",
    "submission_confirmed",
    "submission_unknown",
    "failed",
    "withdrawn",
    "interview_scheduled",
    "offer_received",
    "rejected",
  ] as ApplicationStatus[]) {
    byStatus[status] = 0;
  }

  let thisMonth = 0;
  let interviewCount = 0;
  let offerCount = 0;
  let submittedCount = 0;
  let responseCount = 0;

  for (const app of apps) {
    byStatus[app.status]++;
    if (new Date(app.createdAt) >= monthStart) thisMonth++;
    if (app.status === "interview_scheduled" || app.interviewDetails?.rounds.length) interviewCount++;
    if (app.status === "offer_received" || app.offerDetails) offerCount++;
    if (["submitted", "submission_confirmed", "submission_unknown"].includes(app.status)) submittedCount++;
    if (["submission_confirmed", "interview_scheduled", "offer_received", "rejected"].includes(app.status)) responseCount++;
  }

  return {
    total: apps.length,
    byStatus,
    thisMonth,
    interviewCount,
    offerCount,
    responseRate: submittedCount > 0 ? Math.round((responseCount / submittedCount) * 100) : 0,
  };
}

/** Export applications */
export async function exportApplications(): Promise<string> {
  const apps = await getApplications();
  return JSON.stringify(apps, null, 2);
}

/** Import applications */
export async function importApplications(json: string): Promise<void> {
  const imported = JSON.parse(json);
  if (!Array.isArray(imported)) throw new Error("Invalid format");
  await saveApplications(imported);
}

/** Delete application */
export async function deleteApplication(id: string): Promise<void> {
  const apps = await getApplications();
  const filtered = apps.filter((a) => a.id !== id);
  await saveApplications(filtered);
}