"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, FileText, Loader2, Save } from "lucide-react";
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

interface Application {
  id: number;
  job_id: number;
  job_title?: string | null;
  job_company?: string | null;
  application_url?: string | null;
  status: string;
  submission_date?: string | null;
  reviewed: boolean;
  notes?: string | null;
  created_at: string;
}

const STATUSES = [
  "Saved",
  "Interested",
  "Review Required",
  "Applied",
  "Screening",
  "Interview",
  "Assessment",
  "Offer",
  "Rejected",
  "Withdrawn",
];

interface ReminderItem {
  id: number;
  job_title?: string | null;
  job_company?: string | null;
  status: string;
  reminder_at?: string | null;
  interview_at?: string | null;
}

function ApplicationsContent() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [statusFilter, setStatusFilter] = useState("All");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [confirming, setConfirming] = useState<Record<number, boolean>>({});
  const [eventsMap, setEventsMap] = useState<Record<number, { id: number; event_type: string; payload?: string | null; created_at: string }[]>>({});
  const [reminders, setReminders] = useState<ReminderItem[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [result, remResult] = await Promise.all([
        api<{ items: Application[] }>("/api/v1/applications?page=1&page_size=100"),
        api<ReminderItem[]>("/api/v1/applications/reminders/upcoming?days=30").catch(() => []),
      ]);
      setApplications(result.items);
      setReminders(remResult);
      setNotes(
        Object.fromEntries(result.items.map((item) => [item.id, item.notes || ""])),
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Could not load applications.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function update(application: Application, changes: Partial<Application>) {
    setBusyId(application.id);
    setError("");
    setNotice("");
    try {
      const updated = await api<Application>(`/api/v1/applications/${application.id}`, {
        method: "PUT",
        body: JSON.stringify(changes),
      });
      setApplications((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      );
      setNotice("Application updated.");
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Update failed.");
    } finally {
      setBusyId(null);
    }
  }

  async function submit(application: Application) {
    if (!confirming[application.id]) {
      setError("Tick the confirmation box before recording a submission.");
      return;
    }
    setBusyId(application.id);
    setError("");
    setNotice("");
    try {
      const updated = await api<Application>(
        `/api/v1/applications/${application.id}/submit?confirm=true`,
        { method: "PUT" },
      );
      setApplications((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      );
      setNotice("Submission recorded after human confirmation.");
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Submission could not be recorded.");
    } finally {
      setBusyId(null);
    }
  }

  async function loadEvents(appId: number) {
    if (eventsMap[appId]) {
      setEventsMap((curr) => {
        const next = { ...curr };
        delete next[appId];
        return next;
      });
      return;
    }
    try {
      const items = await api<{ id: number; event_type: string; payload?: string | null; created_at: string }[]>(
        `/api/v1/applications/${appId}/events`,
      );
      setEventsMap((curr) => ({ ...curr, [appId]: items }));
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Could not load application history.");
    }
  }

  function exportCsv() {
    const header = ["id", "job_title", "company", "status", "reviewed", "created_at"];
    const rows = filtered.map((item) => [
      item.id,
      item.job_title || "",
      item.job_company || "",
      item.status,
      item.reviewed,
      item.created_at,
    ]);
    const escapeCsvCell = (value: unknown) => {
      const s = String(value ?? "");
      const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const csv = [header, ...rows]
      .map((row) => row.map(escapeCsvCell).join(","))
      .join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "jobpilot-applications.csv";
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }

  const filtered = useMemo(
    () =>
      statusFilter === "All"
        ? applications
        : applications.filter((item) => item.status === statusFilter),
    [applications, statusFilter],
  );

  return (
    <>
      <PageHeader
        title="Applications"
        description="A deliberate record of what you sent. JobPilot never submits an application on its own."
        actions={
          <button type="button" onClick={exportCsv} disabled={filtered.length === 0} className={buttonSecondary}>
            <Download className="h-4 w-4" aria-hidden="true" />
            Export CSV
          </button>
        }
      />

      {error ? <ErrorBanner message={error} /> : null}
      {notice ? (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800" role="status">
          {notice}
        </div>
      ) : null}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <label htmlFor="status-filter" className="text-sm font-medium text-slate-700">
          Status
        </label>
        <select
          id="status-filter"
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option>All</option>
          {STATUSES.map((status) => (
            <option key={status}>{status}</option>
          ))}
        </select>
        <span className="text-sm text-slate-500">{filtered.length} shown</span>
      </div>

      {reminders.length > 0 ? (
        <Card className="mb-4 p-4">
          <h2 className="text-sm font-semibold text-slate-900">Upcoming follow-ups &amp; interviews ({reminders.length})</h2>
          <ul className="mt-2 space-y-1 text-xs text-slate-600">
            {reminders.map((rem) => (
              <li key={rem.id}>
                <span className="font-medium text-slate-800">{rem.job_title || `App #${rem.id}`}</span>
                {rem.job_company ? ` (${rem.job_company})` : ""} · {rem.status}
                {rem.interview_at ? ` · Interview: ${rem.interview_at.slice(0, 10)}` : ""}
                {rem.reminder_at ? ` · Reminder: ${rem.reminder_at.slice(0, 10)}` : ""}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {loading ? (
        <Loading label="Loading applications…" />
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState
            title="No application records"
            description="Open Find jobs, review a real listing and choose Track to create a record. You can update its status here as the process moves."
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((application) => (
            <Card key={application.id} className="p-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <FileText className="h-4 w-4 text-slate-400" aria-hidden="true" />
                    <h2 className="font-medium text-slate-900">
                      {application.job_title || `Job #${application.job_id}`}
                    </h2>
                    <Badge
                      tone={
                        application.status === "Offer"
                          ? "green"
                          : application.status === "Rejected"
                            ? "red"
                            : application.status === "Applied"
                              ? "indigo"
                              : "slate"
                      }
                    >
                      {application.status}
                    </Badge>
                    {application.reviewed ? <Badge tone="green">reviewed</Badge> : null}
                  </div>
                  <p className="mt-1 text-sm text-slate-500">
                    {application.job_company || "Company not recorded"} · Created{" "}
                    {application.created_at.slice(0, 10)}
                    {application.submission_date
                      ? ` · Submitted ${application.submission_date}`
                      : ""}
                  </p>
                  {application.application_url ? (
                    <a
                      href={application.application_url}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="mt-1 inline-block text-xs font-medium text-indigo-700 hover:underline"
                    >
                      Open original job page
                    </a>
                  ) : null}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <label className="sr-only" htmlFor={`status-${application.id}`}>
                    Update status
                  </label>
                  <select
                    id={`status-${application.id}`}
                    value={application.status}
                    onChange={(event) =>
                      void update(application, { status: event.target.value })
                    }
                    disabled={busyId === application.id}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
                  >
                    {STATUSES.map((status) => (
                      <option key={status}>{status}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      void update(application, {
                        notes: notes[application.id] || "",
                      })
                    }
                    disabled={busyId === application.id}
                    className={buttonSecondary}
                  >
                    <Save className="h-4 w-4" aria-hidden="true" />
                    Save notes
                  </button>
                  {!application.reviewed ? (
                    <button
                      type="button"
                      onClick={() => void update(application, { reviewed: true })}
                      disabled={busyId === application.id}
                      className={buttonSecondary}
                    >
                      Mark reviewed
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void loadEvents(application.id)}
                    className={buttonSecondary}
                  >
                    {eventsMap[application.id] ? "Hide history" : "History"}
                  </button>
                </div>
              </div>

              {eventsMap[application.id] ? (
                <ul className="mt-3 space-y-1 rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs text-slate-600">
                  {eventsMap[application.id].length === 0 ? (
                    <li>No recorded events yet.</li>
                  ) : (
                    eventsMap[application.id].map((ev) => (
                      <li key={ev.id}>
                        <span className="font-medium text-slate-800">{ev.event_type}</span> ·{" "}
                        {ev.created_at.slice(0, 10)}
                        {ev.payload ? ` — ${ev.payload}` : ""}
                      </li>
                    ))
                  )}
                </ul>
              ) : null}

              <label className="mt-3 block">
                <span className="sr-only">Notes</span>
                <textarea
                  rows={2}
                  value={notes[application.id] || ""}
                  onChange={(event) =>
                    setNotes((current) => ({
                      ...current,
                      [application.id]: event.target.value,
                    }))
                  }
                  className={inputClass}
                  placeholder="Interview notes, contacts, next action…"
                />
              </label>

              <div className="mt-3 flex flex-col gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2">
                  <input
                    id={`confirm-${application.id}`}
                    type="checkbox"
                    checked={Boolean(confirming[application.id])}
                    onChange={(event) =>
                      setConfirming((current) => ({
                        ...current,
                        [application.id]: event.target.checked,
                      }))
                    }
                    className="mt-1 h-4 w-4 rounded border-amber-300"
                  />
                  <label htmlFor={`confirm-${application.id}`} className="text-xs text-amber-900">
                    I reviewed the real form and confirm this submission happened outside
                    JobPilot. This only records it.
                  </label>
                </div>
                <button
                  type="button"
                  onClick={() => void submit(application)}
                  disabled={
                    busyId === application.id ||
                    (application.status === "Applied" && Boolean(application.submission_date)) ||
                    !application.reviewed
                  }
                  className={buttonPrimary}
                >
                  {busyId === application.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : null}
                  Record submission
                </button>
              </div>
              {!application.reviewed ? (
                <p className="mt-2 text-xs text-slate-500">
                  Mark this record reviewed (save notes after setting Reviewed) before
                  recording a submission.
                </p>
              ) : null}
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

export default function ApplicationsPage() {
  return (
    <AppShell>
      <ApplicationsContent />
    </AppShell>
  );
}
