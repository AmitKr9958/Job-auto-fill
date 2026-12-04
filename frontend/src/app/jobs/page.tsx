"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  Bot,
  BriefcaseBusiness,
  ExternalLink,
  Filter,
  Loader2,
  MapPin,
  Search,
  Sparkles,
  Target,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import {
  Badge,
  Card,
  EmptyState,
  ErrorBanner,
  Loading,
  PageHeader,
  buttonPrimary,
  buttonSecondary,
  inputClass,
} from "@/components/ui";
import { ApiError, api } from "@/lib/api";

interface Job {
  id: number;
  title: string;
  company_name?: string | null;
  location?: string | null;
  remote_allowed: boolean;
  employment_type?: string | null;
  salary_range?: string | null;
  seniority?: string | null;
  job_description?: string | null;
  url: string;
  source: string;
  posted_date?: string | null;
  job_status: string;
}

interface MatchResult {
  match_score: number;
  match_percent: number;
  subscores: {
    skills_match: number;
    experience_match: number;
    education_match?: number;
    skills_matched?: string | null;
    skills_missing?: string | null;
    rationale?: string | null;
    recommendation?: string | null;
  };
}

interface DiscoverResponse {
  jobs: Job[];
  created: number;
  existing: number;
  unavailable: { source: string; reason: string }[];
  sources: Record<string, number>;
  attribution: string[];
}

const SOURCE_OPTIONS = [
  { id: "arbeitnow", label: "Arbeitnow" },
  { id: "remotive", label: "Remotive" },
  { id: "adzuna", label: "Adzuna (key required)" },
];

function salary(job: Job) {
  return job.salary_range || "Not provided";
}

export default function JobsPage() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [keywords, setKeywords] = useState("");
  const [location, setLocation] = useState("");
  const [remoteOnly, setRemoteOnly] = useState(false);
  const [employmentType, setEmploymentType] = useState("");
  const [sources, setSources] = useState<string[]>(["arbeitnow", "remotive"]);
  const [selected, setSelected] = useState<Job | null>(null);
  const [match, setMatch] = useState<MatchResult | null>(null);
  const [coverLetter, setCoverLetter] = useState("");
  const [coverBusy, setCoverBusy] = useState(false);

  const loadRegistry = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await api<{ items: Job[] }>("/api/v1/jobs?page=1&page_size=100");
      setJobs(result.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Could not load the job registry.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRegistry();
  }, [loadRegistry]);

  async function discover() {
    setWorking("discover");
    setError("");
    setNotice("");
    try {
      const result = await api<DiscoverResponse>(
        "/api/v1/jobs/discover",
        {
          method: "POST",
          body: JSON.stringify({
            keywords,
            location,
            sources,
            limit: 50,
          }),
        },
        90_000,
      );
      setJobs(result.jobs);
      const unavailable = result.unavailable
        .map((item) => `${item.source}: ${item.reason}`)
        .join(" · ");
      setNotice(
        `Fetched ${result.jobs.length} live records (${result.created} new, ${result.existing} already tracked).` +
          (unavailable ? ` Unavailable — ${unavailable}` : ""),
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Live discovery failed.");
    } finally {
      setWorking("");
    }
  }

  async function filterRegistry() {
    setWorking("filter");
    setError("");
    setNotice("");
    try {
      const result = await api<Job[]>("/api/v1/jobs/search", {
        method: "POST",
        body: JSON.stringify({
          keywords: keywords || null,
          location: location || null,
          remote: remoteOnly ? true : null,
          employment_type: employmentType || null,
        }),
      });
      setJobs(result);
      setNotice(`${result.length} matching records in your registry.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Search failed.");
    } finally {
      setWorking("");
    }
  }

  async function runMatch(job: Job) {
    setSelected(job);
    setMatch(null);
    setCoverLetter("");
    setWorking(`match-${job.id}`);
    setError("");
    try {
      const result = await api<MatchResult>(`/api/v1/jobs/${job.id}/match`, {
        method: "GET",
      });
      setMatch(result);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Match calculation failed.");
    } finally {
      setWorking("");
    }
  }

  async function createApplication(job: Job) {
    setWorking(`apply-${job.id}`);
    setError("");
    try {
      await api(`/api/v1/applications`, {
        method: "POST",
        body: JSON.stringify({
          job_id: job.id,
          application_url: job.url,
          status: "Review Required",
          reviewed: false,
        }),
      });
      setNotice(`Application record created for “${job.title}”. Nothing was submitted.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Could not create application record.");
    } finally {
      setWorking("");
    }
  }

  async function draftCoverLetter(job: Job) {
    if (!job.job_description) {
      setError("This source did not provide a description, so a tailored letter is not possible.");
      return;
    }
    setCoverBusy(true);
    setError("");
    try {
      const result = await api<{ content: string }>(
        `/api/v1/cover-letters/${job.id}/generate`,
        {
          method: "POST",
          body: JSON.stringify({
            job_title: job.title,
            job_description: job.job_description,
          }),
        },
        320_000,
      );
      setCoverLetter(result.content);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Cover letter generation failed.");
    } finally {
      setCoverBusy(false);
    }
  }

  const selectedDescription = useMemo(
    () => (selected?.job_description || "").slice(0, 1200),
    [selected],
  );

  return (
    <AppShell>
      <PageHeader
        title="Find jobs"
        description="Search public sources or your local registry. Records keep their original source link and never invent salary data."
      />

      {error ? <ErrorBanner message={error} /> : null}
      {notice ? (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800" role="status">
          {notice}
        </div>
      ) : null}

      <Card className="mb-6 p-4">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <label className="block xl:col-span-2">
            <span className="mb-1 block text-sm font-medium text-slate-700">Keywords</span>
            <input
              value={keywords}
              onChange={(event) => setKeywords(event.target.value)}
              className={inputClass}
              placeholder="Power BI, data analyst, SQL…"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700">Location</span>
            <input
              value={location}
              onChange={(event) => setLocation(event.target.value)}
              className={inputClass}
              placeholder="India, Remote, Delhi…"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700">Employment type</span>
            <input
              value={employmentType}
              onChange={(event) => setEmploymentType(event.target.value)}
              className={inputClass}
              placeholder="Full time, contract…"
            />
          </label>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={remoteOnly}
              onChange={(event) => setRemoteOnly(event.target.checked)}
              className="h-4 w-4 rounded border-slate-300"
            />
            Remote only
          </label>
          <div className="flex flex-wrap gap-3">
            {SOURCE_OPTIONS.map((source) => (
              <label key={source.id} className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={sources.includes(source.id)}
                  onChange={(event) =>
                    setSources((current) =>
                      event.target.checked
                        ? [...new Set([...current, source.id])]
                        : current.filter((item) => item !== source.id),
                    )
                  }
                  className="h-4 w-4 rounded border-slate-300"
                />
                {source.label}
              </label>
            ))}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void discover()}
            disabled={working !== "" || sources.length === 0}
            className={buttonPrimary}
          >
            {working === "discover" ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            )}
            Discover live jobs
          </button>
          <button
            type="button"
            onClick={() => void filterRegistry()}
            disabled={working !== ""}
            className={buttonSecondary}
          >
            {working === "filter" ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Filter className="h-4 w-4" aria-hidden="true" />
            )}
            Filter registry
          </button>
          <button type="button" onClick={() => void loadRegistry()} className={buttonSecondary}>
            <Search className="h-4 w-4" aria-hidden="true" />
            Latest records
          </button>
        </div>
      </Card>

      {loading ? (
        <Loading label="Loading job registry…" />
      ) : jobs.length === 0 ? (
        <Card>
          <EmptyState
            title="No jobs yet"
            description="Run Discover live jobs. If a source is unavailable, the reason is shown above instead of substituting fake listings."
          />
        </Card>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
          <Card>
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <h2 className="font-semibold">Results</h2>
              <span className="text-xs text-slate-500">{jobs.length} records</span>
            </div>
            <ul className="divide-y divide-slate-100">
              {jobs.map((job) => (
                <li key={job.id} className="px-4 py-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900">{job.title}</p>
                      <p className="text-sm text-slate-600">
                        {job.company_name || "Company not provided"}
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" aria-hidden="true" />
                          {job.location || "Not provided"}
                        </span>
                        <span>·</span>
                        <span>{salary(job)}</span>
                        {job.posted_date ? (
                          <>
                            <span>·</span>
                            <span>Posted {job.posted_date}</span>
                          </>
                        ) : null}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Badge tone="indigo">{job.source}</Badge>
                      {job.remote_allowed ? <Badge tone="green">Remote</Badge> : null}
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void runMatch(job)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {working === `match-${job.id}` ? (
                        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                      ) : (
                        <Target className="h-3 w-3" aria-hidden="true" />
                      )}
                      Match
                    </button>
                    <button
                      type="button"
                      onClick={() => void createApplication(job)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <BriefcaseBusiness className="h-3 w-3" aria-hidden="true" />
                      Track
                    </button>
                    <a
                      href={job.url}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      Source
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          </Card>

          <div className="space-y-6">
            <Card className="p-4">
              <h2 className="font-semibold">Match details</h2>
              {!selected ? (
                <p className="mt-2 text-sm text-slate-500">
                  Choose Match on a job to calculate the explainable score from your profile.
                </p>
              ) : (
                <div className="mt-3">
                  <p className="text-sm font-medium text-slate-900">{selected.title}</p>
                  <p className="text-xs text-slate-500">
                    {selected.company_name || "Company not provided"}
                  </p>
                  {working === `match-${selected.id}` ? (
                    <div className="mt-4 flex items-center gap-2 text-sm text-slate-500">
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Scoring…
                    </div>
                  ) : match ? (
                    <div className="mt-4">
                      <div className="flex items-baseline gap-2">
                        <span className="text-3xl font-semibold tabular-nums">
                          {Math.round(match.match_percent)}%
                        </span>
                        <Badge
                          tone={
                            match.match_percent >= 70
                              ? "green"
                              : match.match_percent >= 40
                                ? "amber"
                                : "red"
                          }
                        >
                          {match.subscores.recommendation || "review"}
                        </Badge>
                      </div>
                      <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-indigo-600"
                          style={{ width: `${Math.min(100, Math.max(0, match.match_percent))}%` }}
                        />
                      </div>
                      <dl className="mt-4 space-y-2 text-sm">
                        <div className="flex justify-between gap-3">
                          <dt className="text-slate-500">Skills</dt>
                          <dd className="font-medium">{Math.round(match.subscores.skills_match * 100)}%</dd>
                        </div>
                        <div className="flex justify-between gap-3">
                          <dt className="text-slate-500">Experience</dt>
                          <dd className="font-medium">{Math.round(match.subscores.experience_match * 100)}%</dd>
                        </div>
                        <div className="flex justify-between gap-3">
                          <dt className="text-slate-500">Education</dt>
                          <dd className="font-medium">
                            {Math.round((match.subscores.education_match ?? 0) * 100)}%
                          </dd>
                        </div>
                      </dl>
                      {match.subscores.rationale ? (
                        <p className="mt-3 text-xs text-slate-500">{match.subscores.rationale}</p>
                      ) : null}
                      {match.subscores.skills_matched ? (
                        <p className="mt-3 text-xs text-emerald-700">
                          Matched: {match.subscores.skills_matched}
                        </p>
                      ) : null}
                      {match.subscores.skills_missing ? (
                        <p className="mt-1 text-xs text-amber-700">
                          Gaps: {match.subscores.skills_missing}
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <p className="mt-2 text-sm text-slate-500">No score loaded.</p>
                  )}
                </div>
              )}
            </Card>

            {selected ? (
              <Card className="p-4">
                <div className="flex items-center gap-2">
                  <Bot className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                  <h2 className="font-semibold">AI cover letter</h2>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Uses the configured provider. A cold local model can take several minutes.
                </p>
                <p className="mt-3 max-h-28 overflow-y-auto rounded-lg bg-slate-50 p-2 text-xs text-slate-600">
                  {selectedDescription || "No description was supplied by this source."}
                </p>
                <button
                  type="button"
                  onClick={() => void draftCoverLetter(selected)}
                  disabled={coverBusy}
                  className={`${buttonPrimary} mt-3 w-full`}
                >
                  {coverBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                  )}
                  {coverBusy ? "Generating…" : "Draft cover letter"}
                </button>
                {coverLetter ? (
                  <div className="mt-3">
                    <textarea
                      readOnly
                      value={coverLetter}
                      rows={12}
                      className={`${inputClass} jp-scrollbar font-mono text-xs`}
                      aria-label="Generated cover letter"
                    />
                    <a
                      href={`data:text/plain;charset=utf-8,${encodeURIComponent(coverLetter)}`}
                      download={`cover-letter-${selected.id}.txt`}
                      className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-indigo-700 hover:underline"
                    >
                      <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                      Download text
                    </a>
                  </div>
                ) : null}
              </Card>
            ) : null}
          </div>
        </div>
      )}
    </AppShell>
  );
}
