import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { CandidateContext } from "@/features/candidates/domain";
import { formatCandidateDisplayName } from "@/features/candidates/domain/candidate-display";
import { createCandidatesService } from "@/features/candidates/create-candidates-service";
import { MATCH_TIER_LABELS, recruitmentStatusLabel } from "@/features/candidates/domain/recruitment-status";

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
    <section className="rounded-xl border bg-card p-5 space-y-3">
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
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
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
                    {c.sourcingMatchTier ? (
                      <Badge variant="outline" className="text-[10px]">
                        {MATCH_TIER_LABELS[c.sourcingMatchTier] ?? c.sourcingMatchTier}
                      </Badge>
                    ) : null}
                    {c.sourcingMatchScore != null ? (
                      <Badge variant="secondary" className="text-[10px]">
                        {c.sourcingMatchScore}
                      </Badge>
                    ) : null}
                  </td>
                  <td className="p-2 text-xs">{recruitmentStatusLabel(c.recruitmentStatus)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}