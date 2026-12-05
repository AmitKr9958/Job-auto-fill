"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bot,
  BriefcaseBusiness,
  CalendarClock,
  CheckCircle2,
  FileText,
  RefreshCw,
  Target,
  TriangleAlert,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import {
  Badge,
  Card,
  EmptyState,
  ErrorBanner,
  Loading,
  PageHeader,
  StatCard,
  buttonSecondary,
} from "@/components/ui";
import { ApiError, api } from "@/lib/api";

interface Analytics {
  total_jobs: number;
  saved_jobs: number;
  applications: { total: number; by_status: Record<string, number> };
  interviews: number;
  rejections: number;
  application_trends: { date: string; count: number }[];
  status_distribution: Record<string, number>;
}

interface ApplicationRow {
  id: number;
  job_id: number;
  job_title?: string | null;
  job_company?: string | null;
  status: string;
  submission_date?: string | null;
  reviewed: boolean;
  created_at: string;
}

interface JobRow {
  id: number;
  title: string;
  company_name?: string | null;
  location?: string | null;
  source: string;
  posted_date?: string | null;
}

interface Profile {
  full_name: string;
  headline?: string | null;
  location?: string | null;
  relevant_experience_years?: number | null;
}

interface AIStatus {
  provider: string;
  model: string;
  configured?: boolean;
  reachable: boolean;
  model_available: boolean;
  is_local: boolean;
  error?: string;
}

function OverviewContent() {
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [applications, setApplications] = useState<ApplicationRow[]>([]);
  const [jobs, setJobs] = useState<JobRow[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [ai, setAi] = useState<AIStatus | null>(null);
  const [reminders, setReminders] = useState<{ id: number; job_title?: string | null; status: string; reminder_at?: string | null; interview_at?: string | null }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const [analyticsResult, applicationsResult, jobsResult, profileResult, aiResult, remResult] =
      await Promise.allSettled([
        api<Analytics>("/api/v1/analytics/dashboard"),
        api<{ items: ApplicationRow[] }>("/api/v1/applications?page=1&page_size=5"),
        api<{ items: JobRow[] }>("/api/v1/jobs?page=1&page_size=5"),
        api<Profile>("/api/v1/users/me/profile"),
        api<AIStatus>("/api/v1/ai/status"),
        api<{ id: number; job_title?: string | null; status: string; reminder_at?: string | null; interview_at?: string | null }[]>("/api/v1/applications/reminders/upcoming?days=30"),
      ]);

    if (analyticsResult.status === "fulfilled") setAnalytics(analyticsResult.value);
    if (applicationsResult.status === "fulfilled")
      setApplications(applicationsResult.value.items);
    if (jobsResult.status === "fulfilled") setJobs(jobsResult.value.items);
    if (profileResult.status === "fulfilled") setProfile(profileResult.value);
    if (aiResult.status === "fulfilled") setAi(aiResult.value);
    else setAi(null);
    if (remResult.status === "fulfilled") setReminders(remResult.value);

    const failures = [
      analyticsResult,
      applicationsResult,
      jobsResult,
      profileResult,
    ].filter((result) => result.status === "rejected") as PromiseRejectedResult[];
    const meaningful = failures.filter(
      (result) => !(result.reason instanceof ApiError && result.reason.status === 404),
    );
    if (meaningful.length) {
      setError(
        meaningful[0].reason instanceof ApiError
          ? meaningful[0].reason.detail
          : "Some dashboard data could not be loaded.",
      );
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const offers = analytics?.applications.by_status?.Offer ?? 0;
  const conversion =
    analytics && analytics.applications.total > 0
      ? `${Math.round((analytics.interviews / analytics.applications.total) * 100)}%`
      : "—";

  return (
    <>
      <PageHeader
        title="Overview"
        description="Everything here is calculated from your own records. No sample metrics."
        actions={
          <button type="button" onClick={() => void load()} className={buttonSecondary}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Refresh
          </button>
        }
      />

      {error ? <ErrorBanner message={error} /> : null}

      {loading ? (
        <Loading label="Loading your workspace…" />
      ) : (
        <div className="space-y-6">
          {!profile ? (
            <div className="jp-fade flex flex-col gap-3 rounded-xl border border-indigo-200 bg-indigo-50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <FileText className="mt-0.5 h-5 w-5 text-indigo-700" aria-hidden="true" />
                <div>
                  <p className="font-medium text-indigo-950">Finish your profile</p>
                  <p className="text-sm text-indigo-800">
                    Upload a resume or add your details so matching and autofill have real data.
                  </p>
                </div>
              </div>
              <Link href="/resume" className="inline-flex items-center gap-1 text-sm font-medium text-indigo-700">
                Open resume studio <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Active job registry"
              value={analytics?.total_jobs ?? 0}
              hint="Records with source links"
            />
            <StatCard
              label="Applications"
              value={analytics?.applications.total ?? 0}
              hint="All statuses"
              tone="info"
            />
            <StatCard
              label="Interviews"
              value={analytics?.interviews ?? 0}
              hint="Tracked interview records"
              tone="warning"
            />
            <StatCard
              label="Offers"
              value={offers}
              hint="Application status = Offer"
              tone="success"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Saved jobs" value={analytics?.saved_jobs ?? 0} />
            <StatCard label="Rejections" value={analytics?.rejections ?? 0} />
            <StatCard label="Applied → interview" value={conversion} />
            <StatCard
              label="AI provider"
              value={ai ? ai.provider : "unavailable"}
              hint={ai ? ai.model : "Status endpoint unreachable"}
              tone={ai?.reachable ? "success" : "warning"}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
            <Card>
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                <div className="flex items-center gap-2">
                  <BriefcaseBusiness className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                  <h2 className="font-semibold">Recent applications</h2>
                </div>
                <Link href="/applications" className="text-sm font-medium text-indigo-700 hover:underline">
                  View all
                </Link>
              </div>
              {applications.length === 0 ? (
                <EmptyState
                  title="No applications yet"
                  description="Search live jobs, review a match, then create an application record when you are ready."
                  action={
                    <Link href="/jobs" className="mt-2 text-sm font-medium text-indigo-700 hover:underline">
                      Find jobs
                    </Link>
                  }
                />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {applications.map((application) => (
                    <li key={application.id} className="flex items-center gap-3 px-4 py-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100">
                        <BriefcaseBusiness className="h-4 w-4 text-slate-500" aria-hidden="true" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {application.job_title || `Job #${application.job_id}`}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {application.job_company || "Company not recorded"} ·{" "}
                          {application.created_at.slice(0, 10)}
                        </p>
                      </div>
                      <Badge tone={application.status === "Offer" ? "green" : "slate"}>
                        {application.status}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <div className="space-y-6">
              <Card className="p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Bot className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                    <h2 className="font-semibold">AI connection</h2>
                  </div>
                  <Badge tone={ai?.reachable ? "green" : "amber"}>
                    {ai?.configured === false
                      ? "not configured"
                      : ai?.reachable
                        ? "reachable"
                        : "not reachable"}
                  </Badge>
                </div>
                <dl className="mt-3 space-y-2 text-sm">
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500">Provider</dt>
                    <dd className="text-right font-medium">{ai?.provider || "—"}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500">Model</dt>
                    <dd className="text-right font-medium">{ai?.model || "—"}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500">Location</dt>
                    <dd className="text-right font-medium">
                      {ai ? (ai.is_local ? "This computer" : "Hosted provider") : "—"}
                    </dd>
                  </div>
                </dl>
                {!ai?.reachable ? (
                  <p className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-800">
                    <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {ai?.error || "Start Ollama and make the configured model available."}
                  </p>
                ) : null}
                <Link href="/settings" className="mt-3 inline-flex text-sm font-medium text-indigo-700 hover:underline">
                  AI settings
                </Link>
              </Card>

              {analytics?.applications?.by_status && Object.keys(analytics.applications.by_status).length > 0 ? (
                <Card className="p-4">
                  <h2 className="font-semibold">Application pipeline breakdown</h2>
                  <dl className="mt-3 space-y-1.5 text-sm">
                    {Object.entries(analytics.applications.by_status).map(([st, cnt]) => (
                      <div key={st} className="flex justify-between gap-2">
                        <dt className="text-slate-600">{st}</dt>
                        <dd className="font-medium tabular-nums">{cnt}</dd>
                      </div>
                    ))}
                  </dl>
                </Card>
              ) : null}

              <Card className="p-4">
                <div className="flex items-center gap-2">
                  <CalendarClock className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                  <h2 className="font-semibold">Upcoming reminders &amp; actions</h2>
                </div>
                {reminders.length > 0 ? (
                  <ul className="mt-2 space-y-1 text-xs text-slate-700">
                    {reminders.slice(0, 4).map((r) => (
                      <li key={r.id}>
                        <b>{r.job_title || `App #${r.id}`}</b> · {r.status} ({(r.interview_at || r.reminder_at || "").slice(0, 10)})
                      </li>
                    ))}
                  </ul>
                ) : null}
                <ol className="mt-3 space-y-2 text-sm text-slate-600">
                  <li className="flex gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                    {profile ? "Profile saved" : "Add your profile details"}
                  </li>
                  <li className="flex gap-2">
                    <Target className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" aria-hidden="true" />
                    {analytics?.total_jobs ? "Review your newest matches" : "Discover live jobs from public sources"}
                  </li>
                  <li className="flex gap-2">
                    <FileText className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                    Tailor one resume before applying
                  </li>
                </ol>
              </Card>
            </div>
          </div>

          <Card>
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <h2 className="font-semibold">Newest job records</h2>
              <Link href="/jobs" className="text-sm font-medium text-indigo-700 hover:underline">
                Search jobs
              </Link>
            </div>
            {jobs.length === 0 ? (
              <EmptyState
                title="No jobs in the registry"
                description="Use Find jobs to pull current listings from Arbeitnow and Remotive. Every listing keeps its original source link."
              />
            ) : (
              <ul className="divide-y divide-slate-100">
                {jobs.map((job) => (
                  <li key={job.id} className="flex items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">{job.title}</p>
                      <p className="truncate text-xs text-slate-500">
                        {job.company_name || "Company not provided"} · {job.location || "Not provided"}
                      </p>
                    </div>
                    <Badge>{job.source}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </>
  );
}

export default function OverviewPage() {
  return (
    <AppShell>
      <OverviewContent />
    </AppShell>
  );
}
