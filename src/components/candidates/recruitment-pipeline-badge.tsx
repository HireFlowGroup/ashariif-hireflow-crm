import { Badge } from "@/components/ui/badge";
import {
  isRecruitmentStatus,
  recruitmentStatusLabel,
} from "@/features/candidates/domain/recruitment-status";
import {
  isVacancyPipelineStage,
  normalizeVacancyPipelineStage,
  vacancyPipelineStageLabel,
} from "@/features/candidates/domain/vacancy-pipeline-stage";
import { cn } from "@/lib/utils";

const STATUS_STYLES: Record<string, string> = {
  new: "bg-muted text-foreground",
  to_review: "bg-accent text-accent-foreground",
  selected: "bg-primary/15 text-primary",
  contacted: "bg-[#6366f1]/15 text-[#4338ca] dark:text-indigo-300",
  in_conversation: "bg-[#6366f1]/20 text-[#4338ca] dark:text-indigo-200",
  interview: "bg-amber-500/15 text-amber-900 dark:text-amber-200",
  proposed: "bg-violet-500/15 text-violet-900 dark:text-violet-200",
  hired: "bg-success/15 text-emerald-800 dark:text-emerald-300",
  rejected: "bg-destructive/10 text-destructive",
  archived: "bg-muted text-muted-foreground",
  discovered: "bg-muted text-foreground",
  shortlisted: "bg-primary/15 text-primary",
  responded: "bg-[#6366f1]/15 text-[#4338ca] dark:text-indigo-300",
  screening: "bg-accent/80 text-accent-foreground",
  submitted: "bg-violet-500/15 text-violet-900 dark:text-violet-200",
  offer: "bg-amber-500/20 text-amber-900 dark:text-amber-200",
  placed: "bg-success/15 text-emerald-800 dark:text-emerald-300",
};

type RecruitmentPipelineBadgeProps = {
  /** Vacaturefase uit pipeline_entries.stage */
  variant?: "vacancy" | "crm";
  status: string | null | undefined;
};

export function RecruitmentPipelineBadge({ status, variant = "vacancy" }: RecruitmentPipelineBadgeProps) {
  if (variant === "crm") {
    if (!status || !isRecruitmentStatus(status)) {
      return <span className="text-sm text-muted-foreground">—</span>;
    }
    return (
      <Badge variant="secondary" className={cn("font-normal", STATUS_STYLES[status] ?? "")}>
        {recruitmentStatusLabel(status)}
      </Badge>
    );
  }

  if (!status?.trim()) {
    return <span className="text-sm text-muted-foreground">—</span>;
  }

  const normalized = normalizeVacancyPipelineStage(status);
  const styleKey = isVacancyPipelineStage(normalized) ? normalized : status;

  return (
    <Badge variant="secondary" className={cn("font-normal", STATUS_STYLES[styleKey] ?? "")}>
      {vacancyPipelineStageLabel(status)}
    </Badge>
  );
}