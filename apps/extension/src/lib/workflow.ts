/**
 * Application workflow state machine. State is persisted in session storage.
 * No transition may click a final submit without explicit user authorization.
 */

export type WorkflowState =
  | "idle" | "detected" | "mapping" | "review" | "filling" | "verifying"
  | "step_complete" | "awaiting_user" | "complete" | "error";

export interface WorkflowRecord {
  url: string;
  state: WorkflowState;
  step: number;
  totalFields: number;
  filledFields: number;
  needsReview: number;
  inaccessibleFrames: string[];
  lastError: string | null;
  finalSubmitAuthorized: boolean;
  updatedAt: string;
}

const KEY = "jobpilot_workflow";

const ALLOWED: Record<WorkflowState, WorkflowState[]> = {
  idle: ["detected"],
  detected: ["mapping", "error", "idle"],
  mapping: ["review", "error", "detected"],
  review: ["filling", "awaiting_user", "error"],
  filling: ["verifying", "error", "awaiting_user"],
  verifying: ["step_complete", "awaiting_user", "error"],
  step_complete: ["mapping", "awaiting_user", "complete"],
  awaiting_user: ["mapping", "filling", "error"],
  complete: ["idle"],
  error: ["detected", "mapping", "idle"],
};

export function canTransition(from: WorkflowState, to: WorkflowState, record?: WorkflowRecord): boolean {
  if (!ALLOWED[from]?.includes(to)) return false;
  if (to === "complete" && !record?.finalSubmitAuthorized) return false;
  return true;
}

export async function getWorkflow(): Promise<WorkflowRecord | null> {
  return new Promise((resolve) => {
    chrome.storage.session.get([KEY], (r: any) => resolve(r?.[KEY] || null));
  });
}

export async function saveWorkflow(record: WorkflowRecord): Promise<void> {
  const current = await getWorkflow();
  const safe = {
    ...record,
    updatedAt: new Date().toISOString(),
    // Preserve an explicit user authorization across step transitions.
    finalSubmitAuthorized: record.finalSubmitAuthorized || current?.finalSubmitAuthorized || false,
  };
  return new Promise((resolve) => chrome.storage.session.set({ [KEY]: safe }, resolve));
}

/** Explicit user action is required to authorize final submission. */
export async function authorizeFinalSubmit(): Promise<void> {
  const record = await getWorkflow();
  if (!record) return;
  return new Promise((resolve) => chrome.storage.session.set({ [KEY]: { ...record, finalSubmitAuthorized: true } }, resolve));
}

export async function resetWorkflow(): Promise<void> {
  return new Promise((resolve) => chrome.storage.session.remove([KEY], resolve));
}

export function newWorkflow(url: string): WorkflowRecord {
  return {
    url, state: "detected", step: 1, totalFields: 0, filledFields: 0, needsReview: 0,
    inaccessibleFrames: [], lastError: null, finalSubmitAuthorized: false, updatedAt: new Date().toISOString(),
  };
}
