"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ExternalLink, Loader2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { MATCH_TIER_LABELS, recruitmentStatusLabel } from "@/features/candidates/domain/recruitment-status";

type CrmRow = {
  id: string;
  firstName: string;
  lastName: string;
  candidateCurrentRole: string | null;
  currentEmployer: string | null;
  location: string | null;
  linkedinUrl: string | null;
  sourcingMatchScore: number | null;
  sourcingMatchTier: string | null;
  recruitmentStatus: string;
  notes: string | null;
  primaryVacancy: {
    vacancyId: string;
    vacancyTitle: string;
    vacancyLocation: string | null;
  } | null;
};

export function SavedCandidatesClient() {
  const [rows, setRows] = useState<CrmRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/candidates?savedOnly=1&limit=200");
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error ?? "Laden mislukt");
        return;
      }
      setRows(payload.items ?? []);
      setTotal(payload.total ?? 0);
    } catch {
      setError("Netwerkfout.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <p className="text-sm text-muted-foreground flex items-center gap-2">
        <Loader2 className="size-4 animate-spin" /> Kandidaten laden…
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{total} opgeslagen kandidaat/kandidaten in CRM.</p>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="overflow-x-auto rounded-md border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
            <tr>
              <th className="p-2">Naam</th>
              <th className="p-2">Functie</th>
              <th className="p-2">Werkgever</th>
              <th className="p-2">Locatie</th>
              <th className="p-2">Match</th>
              <th className="p-2">Vacature</th>
              <th className="p-2">Status</th>
              <th className="p-2">Notities</th>
              <th className="p-2" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-t align-top hover:bg-muted/30">
                <td className="p-2 font-medium">
                  <Link href={`/candidates/${row.id}`} className="hover:underline">
                    {row.firstName} {row.lastName}
                  </Link>
                </td>
                <td className="p-2 text-muted-foreground">{row.candidateCurrentRole ?? "—"}</td>
                <td className="p-2 text-muted-foreground">{row.currentEmployer ?? "—"}</td>
                <td className="p-2">{row.location ?? "—"}</td>
                <td className="p-2 space-y-1">
                  {row.sourcingMatchTier ? (
                    <Badge variant="outline" className="text-[10px] font-normal">
                      {MATCH_TIER_LABELS[row.sourcingMatchTier] ?? row.sourcingMatchTier}
                    </Badge>
                  ) : null}
                  {row.sourcingMatchScore != null ? <Badge variant="secondary">{row.sourcingMatchScore}</Badge> : "—"}
                </td>
                <td className="p-2">
                  {row.primaryVacancy ? (
                    <Link href={`/vacancies/${row.primaryVacancy.vacancyId}`} className="hover:underline">
                      {row.primaryVacancy.vacancyTitle}
                    </Link>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="p-2">{recruitmentStatusLabel(row.recruitmentStatus)}</td>
                <td className="p-2 max-w-[140px] truncate text-xs text-muted-foreground">{row.notes ?? "—"}</td>
                <td className="p-2">
                  {row.linkedinUrl ? (
                    <a href={row.linkedinUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-7 items-center rounded-md border px-2 hover:bg-muted">
                      <ExternalLink className="size-3" />
                    </a>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">
            Nog geen opgeslagen kandidaten. Gebruik Sourcing en klik Opslaan.
          </p>
        ) : null}
      </div>
    </div>
  );
}