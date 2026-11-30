import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { CandidateContext } from "@/features/candidates/domain";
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
    limit: 50,
  });

  return (
    <section className="rounded-xl border bg-card p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">Gekoppelde kandidaten</h2>
          <p className="text-sm text-muted-foreground">{total} kandidaat/kandidaten voor {props.vacancyTitle}</p>
        </div>
        <Link
          href={`/candidates?vacancyId=${props.vacancyId}`}
          className={cn(buttonVariants({ variant: "default", size: "sm" }))}
        >
          Nieuwe kandidaten zoeken
        </Link>
      </div>

      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nog geen kandidaten gekoppeld. Sla kandidaten op vanuit{" "}
          <Link href="/candidates" className="underline">
            Candidate Sourcing
          </Link>
          .
        </p>
      ) : (
        <ul className="divide-y text-sm">
          {items.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div>
                <Link href={`/candidates/${c.id}`} className="font-medium hover:underline">
                  {c.firstName} {c.lastName}
                </Link>
                <p className="text-muted-foreground">
                  {c.candidateCurrentRole ?? "functie onbekend"}
                  {c.sourcingMatchScore != null ? ` · match ${c.sourcingMatchScore}` : ""}
                  {c.sourcingMatchTier ? ` · ${MATCH_TIER_LABELS[c.sourcingMatchTier] ?? c.sourcingMatchTier}` : ""}
                </p>
              </div>
              <span className="text-xs text-muted-foreground">{recruitmentStatusLabel(c.recruitmentStatus)}</span>
            </li>
          ))}
        </ul>
      )}

      <Link href="/candidates" className={cn(buttonVariants({ variant: "link" }), "px-0 h-auto")}>
        Alle opgeslagen kandidaten →
      </Link>
    </section>
  );
}