import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { MATCH_TIER_LABELS } from "@/features/candidates/domain/recruitment-status";

const TIER_STYLES: Record<string, string> = {
  strong_match: "border-success/30 bg-success/10 text-emerald-800 dark:text-emerald-300",
  potential_match: "border-primary/30 bg-primary/10 text-primary",
  needs_review: "border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200",
};

export function MatchTierBadge({ tier }: { tier: string | null | undefined }) {
  if (!tier) return null;
  const label = MATCH_TIER_LABELS[tier] ?? tier;
  return (
    <Badge
      variant="outline"
      className={cn("text-[10px] font-medium", TIER_STYLES[tier] ?? "")}
    >
      {label}
    </Badge>
  );
}