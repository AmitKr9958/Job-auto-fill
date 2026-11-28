// Provider-agnostic AI client.
// Uses the same OpenAPI contract as the backend (JSON chat completions). No
// secrets are stored here - the backend holds credentials.

import type {
  JobDetection,
  FormDetection,
  FormField,
  MatchScore,
  ApplicationStatus,
} from "../types";

export interface AIConfig {
  provider: string;
  baseUrl: string;
  model: string;
  temperature: number;
  timeoutMs: number;
}

let _cfg: AIConfig = {
  provider: "ollama",
  baseUrl: "http://127.0.0.1:11434/v1",
  model: "gemma4:12b",
  temperature: 0.2,
  timeoutMs: 120_000,
};

export function getConfig(): AIConfig { return _cfg; }
export function setConfig(cfg: AIConfig) { _cfg = cfg; }

export async function aiDetectJob(jobUrl: string): Promise<JobDetection> {
  const res = await fetch(`${_cfg.baseUrl}/ai/detect-job`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ job_url: jobUrl }),
  });
  if (!res.ok) throw new Error(`aiDetectJob ${res.status}`);
  return res.json() as Promise<JobDetection>;
}

export async function aiDetectForm(url: string): Promise<FormDetection> {
  const res = await fetch(`${_cfg.baseUrl}/ai/detect-form`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  });
  if (!res.ok) throw new Error(`aiDetectForm ${res.status}`);
  return res.json() as Promise<FormDetection>;
}

export async function aiFillField(
  formId: string,
  fieldId: string,
  value: string
): Promise<FormField> {
  const res = await fetch(`${_cfg.baseUrl}/ai/fill-field`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ form_id: formId, field_id: fieldId, value }),
  });
  if (!res.ok) throw new Error(`aiFillField ${res.status}`);
  return res.json() as Promise<FormField>;
}

export async function aiSubmit(formId: string): Promise<ApplicationStatus> {
  const res = await fetch(`${_cfg.baseUrl}/ai/submit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ form_id: formId }),
  });
  if (!res.ok) throw new Error(`aiSubmit ${res.status}`);
  return res.json() as Promise<ApplicationStatus>;
}

export async function aiVerify(formId: string): Promise<ApplicationStatus> {
  const res = await fetch(`${_cfg.baseUrl}/ai/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ form_id: formId }),
  });
  if (!res.ok) throw new Error(`aiVerify ${res.status}`);
  return res.json() as Promise<ApplicationStatus>;
}

export async function aiMatchJob(jobUrl: string): Promise<MatchScore> {
  const res = await fetch(`${_cfg.baseUrl}/ai/match`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ job_url: jobUrl }),
  });
  if (!res.ok) throw new Error(`aiMatchJob ${res.status}`);
  const json = await res.json();
  if (typeof json.score !== "number" || !Array.isArray(json.missing_skills)) {
    throw new Error("Malformed match response from AI provider");
  }
  return json as MatchScore;
}

export async function aiGenerateResume(
  jobUrl: string,
  masterResumeId: string
): Promise<{ versionId: string; atsScore: number; content: string }> {
  const res = await fetch(`${_cfg.baseUrl}/ai/resume`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ job_url: jobUrl, master_resume_id: masterResumeId }),
  });
  if (!res.ok) throw new Error(`aiGenerateResume ${res.status}`);
  return res.json() as Promise<{ versionId: string; atsScore: number; content: string }>;
}

export async function aiGenerateCoverLetter(
  jobUrl: string,
  masterResumeId: string
): Promise<{ id: string; content: string }> {
  const res = await fetch(`${_cfg.baseUrl}/ai/cover-letter`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ job_url: jobUrl, master_resume_id: masterResumeId }),
  });
  if (!res.ok) throw new Error(`aiGenerateCoverLetter ${res.status}`);
  return res.json() as Promise<{ id: string; content: string }>;
}

export async function aiAnswerScreening(
  jobUrl: string,
  questions: string[]
): Promise<{ answer: string; question: string }[]> {
  const res = await fetch(`${_cfg.baseUrl}/ai/screening`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ job_url: jobUrl, questions }),
  });
  if (!res.ok) throw new Error(`aiAnswerScreening ${res.status}`);
  return res.json() as Promise<{ answer: string; question: string }[]>;
}

export function setProvider(cfg: Partial<AIConfig>) {
  _cfg = { ..._cfg, ...cfg };
}
