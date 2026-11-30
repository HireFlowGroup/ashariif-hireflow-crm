import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { MatchTierBadge } from "@/components/candidates/match-tier-badge";
import { RecruitmentPipelineBadge } from "@/components/candidates/recruitment-pipeline-badge";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { CandidateContext } from "@/features/candidates/domain";
import { formatCandidateDisplayName } from "@/features/candidates/domain/candidate-display";
import { createCandidatesService } from "@/features/candidates/create-candidates-service";

export async function VacancyLinkedCandidates(props: {
  context: CandidateContext;
  vacancyId: string;
  vacancyTitle: string;
}) {
  const service = await createCandidatesService();
  const { items, total } = await service.listCrmCandidates(props.context, {
    vacancyId: props.vacancyId,
    limit: 100,
    sort: "score_desc",
    hideUnverifiedNames: true,
  });

  return (
    <section className="hf-surface space-y-3 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">Gekoppelde kandidaten</h2>
          <p className="text-xs text-muted-foreground">
            {total} kandidaat/kandidaten · gesorteerd op matchscore
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href={`/candidates?tab=saved&vacancyId=${props.vacancyId}`}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            CRM-filter
          </Link>
          <Link href="/candidates" className={cn(buttonVariants({ variant: "default", size: "sm" }))}>
            Sourcing
          </Link>
        </div>
      </div>

      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nog geen gekoppelde kandidaten.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="hf-data-table">
            <thead>
              <tr>
                <th className="p-2">Naam</th>
                <th className="p-2">Functie</th>
                <th className="p-2">Match</th>
                <th className="p-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {items.map((c) => (
                <tr key={c.id} className="border-t">
                  <td className="p-2">
                    <Link href={`/candidates/${c.id}`} className="font-medium hover:underline">
                      {formatCandidateDisplayName(c)}
                    </Link>
                  </td>
                  <td className="p-2 text-muted-foreground">
                    {c.candidateCurrentRole ?? "—"}
                    {c.currentEmployer ? ` · ${c.currentEmployer}` : ""}
                  </td>
                  <td className="p-2 space-x-1">
                    <MatchTierBadge tier={c.sourcingMatchTier} />
                    {c.sourcingMatchScore != null ? (
                      <Badge variant="secondary" className="text-[10px]">
                        {c.sourcingMatchScore}
                      </Badge>
                    ) : null}
                  </td>
                  <td className="p-2 text-xs">
                    <RecruitmentPipelineBadge status={c.recruitmentStatus} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}