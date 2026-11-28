/**
 * AI JobPilot Pro 2.0 — application analytics.
 *
 * Pure functions: no storage access, no side effects. All rates are
 * fractions in 0..1 (0 when a denominator is zero, never NaN).
 */

import type { ApplicationRecord, ApplicationStatus } from "./application-tracker";
import type { Analytics } from "./v2-contracts";

/** Pipeline order used for conversion calculations. */
const STAGES = ["saved", "applied", "screening", "interview", "offer"] as const;

/** All tracked statuses, including ones with a zero count (stable byStatus shape). */
const ALL_STATUSES: ApplicationStatus[] = [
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
];

/**
 * Approximation from the statuses the tracker actually provides:
 * saved     <- prepared / autofilled / awaiting_approval
 * applied    <- submitted / submission_unknown / failed / withdrawn / rejected
 * screening  <- submission_confirmed (employer acknowledged)
 * interview  <- interview_scheduled (or any recorded interview round)
 * offer      <- offer_received (or any recorded offer)
 */
const STATUS_STAGE: Record<string, number> = {
  prepared: 0,
  autofilled: 0,
  awaiting_approval: 0,
  submitted: 1,
  submission_unknown: 1,
  failed: 1,
  withdrawn: 1,
  rejected: 1,
  submission_confirmed: 2,
  interview_scheduled: 3,
  offer_received: 4,
};

/** Status order used by the funnel: saved -> applied -> screening -> interview -> offer. */
export function funnelStages(): string[] {
  return [...STAGES];
}

function round4(value: number): number {
  return Number.isFinite(value) ? Math.round(value * 10000) / 10000 : 0;
}

/** Furthest pipeline stage reached, including evidence from history and details. */
function stageOf(app: ApplicationRecord): number {
  let stage = STATUS_STAGE[app && app.status] || 0;
  const history = (app && app.statusHistory) || [];
  for (const transition of history) {
    // Either side of a transition is evidence the pipeline stage was reached
    // (e.g. interview_scheduled -> rejected still reached interview).
    for (const endpoint of [transition && transition.from, transition && transition.to]) {
      const reached = typeof endpoint === "string" ? STATUS_STAGE[endpoint] : undefined;
      if (typeof reached === "number" && reached > stage) stage = reached;
    }
  }
  if (app && app.interviewDetails && app.interviewDetails.rounds && app.interviewDetails.rounds.length) {
    stage = Math.max(stage, 3);
  }
  if (app && app.offerDetails) stage = Math.max(stage, 4);
  return stage;
}

function activityTime(app: ApplicationRecord): number | null {
  const raw = app && (app.submittedAt || app.createdAt);
  if (!raw) return null;
  const t = new Date(raw as string).getTime();
  return Number.isFinite(t) ? t : null;
}

function isoDay(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Build eight Monday-aligned week buckets ending with the week containing `now`. */
function weekBuckets(nowMs: number): { week: string; start: number; end: number; applied: number }[] {
  const date = new Date(nowMs);
  const mondayOffset = (date.getDay() + 6) % 7;
  const thisMonday = new Date(date.getFullYear(), date.getMonth(), date.getDate() - mondayOffset);
  const buckets: { week: string; start: number; end: number; applied: number }[] = [];
  for (let i = 7; i >= 0; i--) {
    const start = new Date(thisMonday);
    start.setDate(start.getDate() - 7 * i);
    const end = new Date(start);
    end.setDate(start.getDate() + 7);
    buckets.push({ week: isoDay(start), start: start.getTime(), end: end.getTime(), applied: 0 });
  }
  return buckets;
}

/**
 * Compute aggregate analytics from application records.
 * Empty input yields zeroes throughout (8 empty week buckets, zero rates).
 */
export function computeAnalytics(apps: ApplicationRecord[], now: Date | string | number = new Date()): Analytics {
  const list = Array.isArray(apps) ? apps : [];
  const when = now instanceof Date ? now.getTime() : new Date(now).getTime();
  const nowMs = Number.isFinite(when) ? when : Date.now();

  const byStatus: Record<string, number> = {};
  for (const status of ALL_STATUSES) byStatus[status] = 0;

  // Stage counts are cumulative: an application counts toward every stage it reached.
  const stageCounts = [0, 0, 0, 0, 0];
  const sourceCounts: Record<string, number> = {};
  let responded = 0;

  for (const app of list) {
    if (!app) continue;
    const status = app.status || "unknown";
    byStatus[status] = (byStatus[status] || 0) + 1;

    const stage = stageOf(app);
    for (let i = 0; i <= stage && i < stageCounts.length; i++) stageCounts[i]++;
    if (stage >= 2) responded++;

    const source = app.job && typeof app.job.source === "string" ? app.job.source.trim() : "";
    if (source) sourceCounts[source] = (sourceCounts[source] || 0) + 1;
  }

  const conversion = STAGES.slice(0, -1).map((from, i) => ({
    from,
    to: STAGES[i + 1],
    rate: stageCounts[i] > 0 ? round4(stageCounts[i + 1] / stageCounts[i]) : 0,
  }));

  const buckets = weekBuckets(nowMs);
  for (const app of list) {
    const t = activityTime(app);
    if (t === null) continue;
    for (const bucket of buckets) {
      if (t >= bucket.start && t < bucket.end) {
        bucket.applied++;
        break;
      }
    }
  }

  const topSources = Object.entries(sourceCounts)
    .map(([source, count]) => ({ source, count }))
    .sort((a, b) => b.count - a.count || a.source.localeCompare(b.source))
    .slice(0, 5);

  return {
    totalApplications: list.length,
    byStatus,
    conversion,
    weeklyActivity: buckets.map((b) => ({ week: b.week, applied: b.applied })),
    responseRate: list.length > 0 ? round4(responded / list.length) : 0,
    topSources,
  };
}
