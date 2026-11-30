import type { ReactNode } from "react";
import type { DashboardKpis } from "@/features/dashboard/domain/dashboard.types";
import { cn } from "@/lib/utils";
import {
  Activity,
  Bell,
  Briefcase,
  Building2,
  Radar,
  Sparkles,
  UserPlus,
  Users,
} from "lucide-react";

type KpiCardProps = {
  label: string;
  value: number;
  icon: ReactNode;
  accent?: "emerald" | "sky" | "amber" | "violet" | "rose";
  suffix?: string;
  format?: "number" | "currency" | "percent";
};

export type { KpiCardProps };

const accentClasses = {
  emerald: "text-emerald-600 dark:text-emerald-400",
  sky: "text-primary",
  amber: "text-amber-600 dark:text-amber-400",
  violet: "text-violet-600 dark:text-violet-400",
  rose: "text-rose-600 dark:text-rose-400",
};

export function KpiCard({ label, value, icon, accent = "sky", suffix, format = "number" }: KpiCardProps) {
  const formattedValue =
    format === "currency"
      ? value.toLocaleString("nl-NL", { style: "currency", currency: "EUR", maximumFractionDigits: 0 })
      : format === "percent"
        ? `${value.toLocaleString("nl-NL", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
        : value.toLocaleString("nl-NL");

  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-sm shadow-slate-900/5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">
            {formattedValue}
            {suffix ? <span className="ml-1 text-sm font-normal text-muted-foreground">{suffix}</span> : null}
          </p>
        </div>
        <div className={cn("rounded-lg border border-border/80 bg-muted/30 p-2", accentClasses[accent])}>
          {icon}
        </div>
      </div>
    </div>
  );
}

type DashboardKpiStripProps = {
  kpis: DashboardKpis;
};

export function DashboardKpiStrip({ kpis }: DashboardKpiStripProps) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-8">
      <KpiCard
        label="Nieuwe Hiring Signals"
        value={kpis.newHiringSignals}
        icon={<Radar className="size-4" />}
        accent="violet"
      />
      <KpiCard
        label="Nieuwe Vacatures"
        value={kpis.newVacancies}
        icon={<Briefcase className="size-4" />}
        accent="sky"
      />
      <KpiCard
        label="Warme Leads"
        value={kpis.warmLeadsCount}
        icon={<Sparkles className="size-4" />}
        accent="emerald"
        suffix="≥70"
      />
      <KpiCard
        label="Nieuwe Bedrijven"
        value={kpis.newCompanies}
        icon={<Building2 className="size-4" />}
        accent="amber"
      />
      <KpiCard
        label="Nieuwe Recruiters"
        value={kpis.newRecruiters}
        icon={<UserPlus className="size-4" />}
        accent="rose"
      />
      <KpiCard
        label="Today's Intelligence"
        value={kpis.todaysIntelligence}
        icon={<Activity className="size-4" />}
        accent="violet"
      />
      <KpiCard
        label="Ongelezen Alerts"
        value={kpis.unreadNotifications}
        icon={<Bell className="size-4" />}
        accent="amber"
      />
      <KpiCard
        label="Top Leads Pool"
        value={kpis.warmLeadsCount}
        icon={<Users className="size-4" />}
        accent="emerald"
      />
    </div>
  );
}
