// Shared TypeScript types for the AI JobPilot Pro extension.

export type JobDetection = {
  title: string;
  company: string;
  location: string;
  salary: string;
  url: string;
  postedAt: string;
  source: string;
  description: string;
};

export type FormField = {
  id: string;
  name: string;
  label: string;
  type: "text" | "email" | "textarea" | "select" | "radio" | "checkbox" | "date" | "file" | "hidden" | "password" | "multiselect";
  value: string;
  required: boolean;
  options: { value: string; label: string }[];
  isMatch: boolean;
  matchReason?: string;
};

export type FormDetection = {
  fields: FormField[];
  steps: { id: string; label: string; fields: string[] }[];
  title: string;
  platform: string;
  url: string;
};

export type AutofillMode = "manual" | "assisted" | "approved";

export type MatchScore = {
  overall: number;
  factors: Record<string, number>;
  missingSkills: string[];
  rationale: string;
};

export type ApplicationStatus =
  | "discovered"
  | "job_verified"
  | "application_started"
  | "form_detected"
  | "autofill_in_progress"
  | "validation"
  | "awaiting_approval"
  | "submission_authorized"
  | "submitted"
  | "confirmed"
  | "failed"
  | "requires_manual_action"
  | "duplicate"
  | "job_expired"
  | "application_closed"
  | "captcha_required"
  | "login_required"
  | "unknown";

export type SyncStatus = "disconnected" | "connecting" | "synced" | "error";

export const SYNC_STATUS: Record<SyncStatus, string> = {
  disconnected: "Disconnected",
  connecting: "Connecting...",
  synced: "Synced",
  error: "Sync error",
};

export const APPLICATION_STATUS: Record<ApplicationStatus, string> = {
  discovered: "Discovered",
  job_verified: "Job verified",
  application_started: "Application started",
  form_detected: "Form detected",
  autofill_in_progress: "Autofill in progress",
  validation: "Validation",
  awaiting_approval: "Awaiting approval",
  submission_authorized: "Submission authorized",
  submitted: "Submitted",
  confirmed: "Confirmed",
  failed: "Failed",
  requires_manual_action: "Manual action required",
  duplicate: "Duplicate",
  job_expired: "Job expired",
  application_closed: "Application closed",
  captcha_required: "Captcha required",
  login_required: "Login required",
  unknown: "Unknown — manual review",
};

export const AUTOFILL_MODES = ["manual", "assisted", "approved"] as const;
export type AutofillModeValue = (typeof AUTOFILL_MODES)[number];
