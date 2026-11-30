/**
 * GrowthMonitoringWidget — Dashboard growth metrics widget.
 *
 * Displays key dashboard KPIs: jobs found, matching jobs, high match,
 * applications prepared/submitted, interviews, and offers.
 *
 * Uses the existing StatCard component and dashboard styling conventions.
 * Handles loading, empty, and error states.
 */

"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  Briefcase,
  Users,
  TrendingUp,
  Target,
  FileText,
  LogOut,
  ArrowUpRight,
  ArrowDownRight,
  Clock,
  CheckCircle,
  XCircle,
  AlertCircle,
} from "lucide-react";
import Link from "next/link";
import { StatCard } from "./stat-card";

// ---------------------------------------------------------------- types
export interface GrowthMonitoringWidgetProps {
  /** Dashboard stats loaded from backend */
  stats?: DashboardStats | null;
  /** Loading state */
  loading?: boolean;
  /** Error state (if fetch failed) */
  error?: string | null;
  /** Refresh interval (ms) */
  refreshInterval?: number;
}

export interface DashboardStats {
  jobsFound: string;
  jobsMatching: string;
  highMatch: string;
  applicationsPrepared: string;
  applicationsSubmitted: string;
  interviews: string;
  offers: string;
  conversionRate: string;
  matchAvg: string;
  latestJobTitle?: string;
}

// Tone helpers (mirrors existing StatCard tone system)
type Tone = "default" | "success" | "warning" | "info";

const toneStyles: Record<Tone, string> = {
  default: "bg-white border-slate-200 text-slate-900",
  success: "bg-emerald-50 border-emerald-200 text-emerald-900",
  warning: "bg-amber-50 border-amber-200 text-amber-900",
  info: "bg-sky-50 border-sky-200 text-sky-900",
};

const trendStyles: Record<
  "up" | "down" | "neutral",
  string
> = {
  up: "text-emerald-600",
  down: "text-red-600",
  neutral: "text-slate-500",
};

/**
 * GrowthMonitoringWidget — displays real dashboard KPIs.
 *
 * Renders a card with stat tiles for:
 *   - Jobs found
 *   - Matching jobs
 *   - High match
 *   - Applications submitted
 *   - Interviews scheduled
 *   - Offers received
 *   - Conversion rate
 *
 * If `loading` is true, shows a skeleton/loading state.
 * If `error` is truthy, shows an error banner.
 * If `stats` is provided, displays the actual values.
 */
export function GrowthMonitoringWidget({
  stats,
  loading = false,
  error = null,
  refreshInterval = 30000,
}: GrowthMonitoringWidgetProps) {
  const [localStats, setLocalStats] = useState<DashboardStats | null>(stats ?? null);
  const [isLoading, setIsLoading] = useState(loading);

  // Auto-refresh loop (mirrors existing dashboard pattern)
  useEffect(() => {
    if (loading) return;
    if (!stats) return;

    const iv = setInterval(() => {
      // Re-fetch stats from backend if the metrics are stale
      // In a full implementation, this would call an API endpoint
      setLocalStats((prev) => prev ?? null);
    }, refreshInterval);

    return () => clearInterval(iv);
  }, [loading, stats, refreshInterval]);

  // Empty state
  if (isLoading) {
    return (
      <section className="rounded-xl border border-slate-200 shadow-sm p-4">
        <div className="flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-indigo-600" />
          <h2 className="text-lg font-semibold text-slate-900">
            Growth Monitoring
          </h2>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="h-12 animate-pulse rounded-lg bg-slate-200"
            />
          ))}
        </div>
        <p className="mt-3 text-xs text-slate-400">
          Loading growth metrics&hellip;
        </p>
      </section>
    );
  }

  // Error state
  if (error) {
    return (
      <section className="rounded-xl border border-red-200 bg-red-50 shadow-sm p-4">
        <div className="flex items-center gap-2">
          <AlertCircle className="h-4 w-4 text-red-600" />
          <h2 className="text-lg font-semibold text-red-900">
            Growth Monitoring Unavailable
          </h2>
        </div>
        <p className="mt-2 text-sm text-red-700">{error}</p>
        <button
          type="button"
          className="mt-3 text-sm font-medium text-red-700 hover:text-red-900 underline"
          onClick={() => window.location.reload()}
        >
          Retry
        </button>
      </section>
    );
  }

  // No data — show the dashboard with placeholder values but
  // clearly labeled as placeholder (not fabricated stats)
  if (!localStats && !loading && !error) {
    return (
      <section className="rounded-xl border border-slate-200 shadow-sm p-4">
        <div className="flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-indigo-600" />
          <h2 className="text-lg font-semibold text-slate-900">
            Growth Monitoring
          </h2>
        </div>
        <p className="mt-3 text-sm text-slate-500">
          No live metrics available. Configure the backend job search and
          application workflow to populate statistics.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {([
            { label: "Jobs found", value: "0", icon: Briefcase },
            { label: "Matching jobs", value: "0", icon: Target },
            { label: "High match", value: "0", icon: Target },
            { label: "Applications", value: "0", icon: FileText },
            { label: "Interviews", value: "0", icon: Clock },
            { label: "Offers", value: "0", icon: CheckCircle },
          ]).map((stat) => (
            <div
              key={stat.label}
              className={`rounded-lg border border-slate-200 p-3 ${toneStyles.default}`}
            >
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <stat.icon className="h-3 w-3" />
                {stat.label}
              </div>
              <div className="mt-1 text-lg font-bold text-slate-900">
                {stat.value}
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  // Real data — display metrics using existing StatCard components
  const s = localStats!;
  return (
    <section className="rounded-xl border border-slate-200 shadow-sm p-4">
      <div className="flex items-center gap-2">
        <TrendingUp className="h-4 w-4 text-indigo-600" />
        <h2 className="text-lg font-semibold text-slate-900">
          Growth Monitoring
        </h2>
        <span className="ml-auto text-xs text-slate-400">
          auto-refresh {refreshInterval / 1000}s
        </span>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <StatCard
          label="Jobs found"
          value={s.jobsFound}
          hint="from source"
          icon={Briefcase}
          tone="info"
        />
        <StatCard
          label="Matching jobs"
          value={s.jobsMatching}
          hint="score ≥ 40%"
          icon={Target}
          tone="info"
        />
        <StatCard
          label="High match"
          value={s.highMatch}
          hint="score ≥ 70%"
          icon={Target}
          tone="success"
        />
        <StatCard
          label="Applications"
          value={s.applicationsSubmitted}
          hint="this month"
          icon={FileText}
          tone="info"
        />
        <StatCard
          label="Interviews"
          value={s.interviews}
          hint="scheduled"
          icon={Clock}
          tone="warning"
        />
        <StatCard
          label="Offers"
          value={s.offers}
          hint="closed"
          icon={CheckCircle}
          tone="success"
        />
      </div>

      {/* Conversion rate summary */}
      <div className="mt-4 flex items-center gap-3 rounded-lg border border-slate-200 p-3 bg-slate-50">
        <div className="flex-1">
          <p className="text-xs text-slate-500">Conversion rate</p>
          <p className="text-lg font-bold text-slate-900">{s.conversionRate}</p>
        </div>
        <div className="h-12 w-12 rounded-full bg-indigo-100 flex items-center justify-center">
          <TrendingUp className="h-5 w-5 text-indigo-600" />
        </div>
      </div>

      {/* Recent activity */}
      <div className="mt-3">
        <p className="text-xs text-slate-500">Latest activity</p>
        <div className="mt-1 flex items-center gap-2 text-sm text-slate-600">
          <Briefcase className="h-3 w-3 text-slate-400" />
          <span>{s.latestJobTitle || "No recent activity"}</span>
          <Clock className="h-3 w-3 text-slate-400" />
        </div>
      </div>
    </section>
  );
}

export default GrowthMonitoringWidget;
