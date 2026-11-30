/**
 * StatCard — reusable dashboard KPI card (shared between page.tsx and
 * growth-monitoring-widget.tsx).
 *
 * Displays a label, a numeric value, an optional hint, and an icon.
 * Supports four tonal variants for visual emphasis.
 */

import { createElement, type ElementType } from "react";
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

export type StatTone = "default" | "success" | "warning" | "info";

interface StatCardProps {
  label: string;
  value: string;
  hint?: string;
  /** Component type (e.g., Briefcase, Users) */
  icon?: ElementType;
  tone?: StatTone;
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "default",
}: StatCardProps) {
  const tones: Record<StatTone, string> = {
    default: "bg-white border-slate-200 text-slate-900",
    success: "bg-emerald-50 border-emerald-200 text-emerald-900",
    warning: "bg-amber-50 border-amber-200 text-amber-900",
    info: "bg-sky-50 border-sky-200 text-sky-900",
  };

  return (
    <div
      className={`rounded-lg border p-3 ${tones[tone]}`}
      title={hint ?? label}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-slate-500">{label}</p>
        {icon && (
          <div className="h-4 w-4 shrink-0">
            {createElement(icon)}
          </div>
        )}
      </div>
      <p
        className={`mt-1 text-lg font-bold leading-tight ${
          tone === "success"
            ? "text-emerald-900"
            : tone === "warning"
            ? "text-amber-900"
            : tone === "info"
            ? "text-sky-900"
            : "text-slate-900"
        }`}
      >
        {value}
      </p>
      {hint && (
        <p className="mt-0.5 text-xs text-slate-400">{hint}</p>
      )}
    </div>
  );
}

export default StatCard;
