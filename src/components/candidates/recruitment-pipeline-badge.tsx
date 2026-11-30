import { Badge } from "@/components/ui/badge";
import { recruitmentStatusLabel } from "@/features/candidates/domain/recruitment-status";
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
};

export function RecruitmentPipelineBadge({ status }: { status: string }) {
  return (
    <Badge variant="secondary" className={cn("font-normal", STATUS_STYLES[status] ?? "")}>
      {recruitmentStatusLabel(status)}
    </Badge>
  );
}