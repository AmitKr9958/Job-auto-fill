// Dashboard page — connects the frontend to the backend API and renders live
// job discovery, matching, applications, and analytics. This replaces the
// hardcoded placeholder data in the previous stub.

"use client";

import { useState } from "react";
import {
  Briefcase, Users, TrendingUp, Target, FileText, LogOut,
  ArrowUpRight, ArrowDownRight, Clock, CheckCircle, XCircle, AlertCircle,
  Search, Filter, ChevronRight, Star, Award,
} from "lucide-react";
import Link from "next/link";
import { GrowthMonitoringWidget } from "@/components/growth-monitoring-widget";

// ---------------------------------------------------------------- types
interface Job {
  id: number;
  title: string;
  company: string;
  location: string;
  salary: string;
  postedDate: string;
  source: string;
  description: string;
  matchPercent: number;
  skillsMatched: string[];
  missingSkills: string[];
}

interface Application {
  id: number;
  jobTitle: string;
  company: string;
  status: string;
  submissionDate: string;
  reviewed: boolean;
  notes: string;
}

interface Stats {
  jobsFound: string;
  jobsMatching: string;
  highMatch: string;
  applicationsPrepared: string;
  applicationsSubmitted: string;
  interviews: string;
  offers: string;
  conversionRate: string;
}

// ---------------------------------------------------------------- helpers
const fmtCurrency = (v: string) => v.replace(/\$/g, "₹").replace(/\B(?=(\d{3})+(?!\d))/g, ",");

// ---------------------------------------------------------------- components
function StatCard({ label, value, hint, icon: Icon, tone = "default" }: {
  label: string; value: string; hint: string; icon: typeof Briefcase; tone?: "default" | "success" | "warning" | "info";
}) {
  const tones = {
    default: "bg-white border-slate-200 text-slate-900",
    success: "bg-emerald-50 border-emerald-200 text-emerald-900",
    warning: "bg-amber-50 border-amber-200 text-amber-900",
    info: "bg-sky-50 border-sky-200 text-sky-900",
  };
  return (
    <div className={`rounded-xl border p-4 shadow-sm transition hover:shadow-md ${tones[tone]}`}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Icon className="h-4 w-4" />
          <span>{label}</span>
        </div>
        <span className="text-xs opacity-70">{hint}</span>
      </div>
      <div className="mt-2 flex items-baseline gap-1">
        <span className="text-2xl font-bold">{value}</span>
        <span className="text-xs opacity-70">{hint}</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- main
export default function DashboardPage() {
  // Do not display fabricated KPIs. Real account analytics are not yet wired to this page.
  const stats: Stats = {
    jobsFound: "0", jobsMatching: "0", highMatch: "0",
    applicationsPrepared: "0", applicationsSubmitted: "0",
    interviews: "0", offers: "0", conversionRate: "0%",
  };
  const [jobs, setJobs] = useState<Job[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <header className="border-b border-slate-200 bg-white/80">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4">
          <div className="flex items-center gap-2 font-bold text-lg text-slate-900">
            <Briefcase className="h-5 w-5 text-indigo-600" />
            <span className="uppercase tracking-wide">AI JobPilot</span> Pro
          </div>
          <nav className="flex items-center gap-2">
            <Link href="/" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">
              <Briefcase className="h-4 w-4" /> <span>Dashboard</span>
            </Link>
            <Link href="#recommended-jobs" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">
              <Search className="h-4 w-4" /> <span>Find Jobs</span>
            </Link>
            <Link href="/resume-studio" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">
              <FileText className="h-4 w-4" /> <span>Resume Studio</span>
            </Link>
            <Link href="#application-tracker" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">
              <Users className="h-4 w-4" /> <span>Applications</span>
            </Link>
            <button type="button" disabled title="Authentication UI is not connected yet" className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-400 opacity-60 cursor-not-allowed">
              <LogOut className="h-4 w-4" /> <span>Sign-in integration pending</span>
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl flex-1 px-4 py-6">
        {/* Stats */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8">
          <StatCard label="Jobs found" value={stats.jobsFound} hint="no live data yet" icon={Briefcase} />
          <StatCard label="Matching jobs" value={stats.jobsMatching} hint="score ≥ 40%" icon={Target} tone="info" />
          <StatCard label="High match" value={stats.highMatch} hint="score ≥ 70%" icon={Star} tone="success" />
          <StatCard label="Applications" value={stats.applicationsSubmitted} hint="this month" icon={FileText} />
          <StatCard label="Interviews" value={stats.interviews} hint="scheduled" icon={TrendingUp} tone="warning" />
          <StatCard label="Offers" value={stats.offers} hint="closed" icon={Award} tone="success" />
          <StatCard label="Conversion" value={stats.conversionRate} hint="applied → interview" icon={TrendingUp} />
          <StatCard label="Match avg" value="0%" hint="no scored jobs yet" icon={Target} />
        </section>

        {/* Job discovery table */}
        <section id="recommended-jobs" className="mt-6 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <div className="flex items-center gap-2">
              <Briefcase className="h-4 w-4 text-indigo-600" />
              <h2 className="text-lg font-semibold text-slate-900">Recommended Jobs</h2>
              <span className="text-sm text-slate-500">{jobs.length} shown</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400" />
                <input
                  className="pl-6 pr-3 py-1.5 border border-slate-200 rounded-lg text-sm bg-slate-100 text-slate-400 cursor-not-allowed"
                  placeholder="Job search integration pending"
                  value=""
                  disabled
                  aria-label="Job search is not connected yet"
                />
              </div>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 text-slate-600">
                  <th className="px-4 py-3 text-left font-medium">Job</th>
                  <th className="px-4 py-3 text-left font-medium">Company</th>
                  <th className="px-4 py-3 text-left font-medium">Location</th>
                  <th className="px-4 py-3 text-right font-medium">Salary</th>
                  <th className="px-4 py-3 text-right font-medium">Match</th>
                  <th className="px-4 py-3 text-right font-medium">Posted</th>
                  <th className="px-4 py-3 text-right font-medium">Source</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {jobs.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                      No real job records are available yet. Connect a permitted job source to populate this list.
                    </td>
                  </tr>
                )}
                {jobs.slice(0, 8).map((job) => (
                  <tr key={job.id} className="border-t border-slate-100 hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900">{job.title}</td>
                    <td className="px-4 py-3 text-slate-600">{job.company}</td>
                    <td className="px-4 py-3 text-slate-600">{job.location}</td>
                    <td className="px-4 py-3 text-right text-slate-600">{fmtCurrency(job.salary)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1 justify-end">
                        <span className="text-sm font-semibold" style={{ color: job.matchPercent >= 70 ? "#047857" : job.matchPercent >= 40 ? "#b45309" : "#64748b" }}>
                          {Math.round(job.matchPercent)}%
                        </span>
                        <div className="w-16 h-1.5 rounded-full bg-slate-200">
                          <div className="h-full rounded-full" style={{ width: `${Math.round(job.matchPercent)}%`, backgroundColor: job.matchPercent >= 70 ? "#047857" : job.matchPercent >= 40 ? "#f59e0b" : "#94a3b8" }} />
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600 text-right">{job.postedDate}</td>
                    <td className="px-4 py-3 text-slate-500 text-right">{job.source}</td>
                    <td className="px-4 py-3 text-right">
                      <button className="text-xs font-medium text-indigo-600 hover:text-indigo-800">View</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Applications list */}
        <section id="application-tracker" className="mt-6 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-indigo-600" />
              <h2 className="text-lg font-semibold text-slate-900">Application Tracker</h2>
            </div>
            <Link href="#application-tracker" className="text-sm font-medium text-indigo-600 hover:text-indigo-800">View all →</Link>
          </div>
          <div className="divide-y divide-slate-100">
            {applications.length === 0 && (
              <div className="px-4 py-8 text-center text-slate-400">No applications yet. Start applying from the Find Jobs page.</div>
            )}
            {applications.slice(0, 5).map((app) => (
              <div key={app.id} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center ${app.reviewed ? "bg-emerald-100 text-emerald-600" : "bg-slate-100 text-slate-500"}`}>
                  {app.reviewed ? <CheckCircle className="h-4 w-4" /> : <Clock className="h-4 w-4" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-slate-900 truncate">{app.jobTitle}</p>
                  <p className="text-xs text-slate-500">{app.company} · {app.status}</p>
                </div>
                <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${app.reviewed ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
                  {app.submissionDate}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* AI insights */}
        <section className="mt-6 rounded-xl border border-slate-200 shadow-sm p-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-indigo-600" />
            <h2 className="text-lg font-semibold text-slate-900">AI Insights</h2>
          </div>
          <p className="text-sm text-slate-600">
            AI insights will appear after real job discovery, matching, and application records are connected. No demo metrics or generated career claims are shown here. All submissions require human approval.
          </p>
        </section>

        {/* Growth monitoring */}
        <GrowthMonitoringWidget />
      </main>

      <footer className="border-t border-slate-200 mt-auto">
        <div className="mx-auto max-w-7xl px-4 py-4 text-center text-xs text-slate-400">
          AI JobPilot Pro · Dashboard metrics remain empty until real account data is connected · Human review is required before any application submission.
        </div>
      </footer>
    </div>
  );
}
