"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { vacancyPipelineStageLabel } from "@/features/candidates/domain/vacancy-pipeline-stage";

type VacancyOption = { id: string; title: string; location: string | null };

type LinkCandidateToVacancyDialogProps = {
  candidateIds: string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
};

const INITIAL_STAGES = ["discovered", "shortlisted"] as const;

export function LinkCandidateToVacancyDialog(props: LinkCandidateToVacancyDialogProps) {
  const [vacancies, setVacancies] = useState<VacancyOption[]>([]);
  const [vacancyId, setVacancyId] = useState("");
  const [pipelineStage, setPipelineStage] = useState<(typeof INITIAL_STAGES)[number]>("discovered");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!props.open) return;
    void (async () => {
      const res = await fetch("/api/vacancies?status=open&limit=100");
      if (!res.ok) return;
      const payload = (await res.json()) as { vacancies?: VacancyOption[] };
      setVacancies(payload.vacancies ?? []);
    })();
  }, [props.open]);

  useEffect(() => {
    if (!props.open) {
      setVacancyId("");
      setPipelineStage("discovered");
      setError(null);
    }
  }, [props.open]);

  const submit = async () => {
    if (!vacancyId || props.candidateIds.length === 0) {
      setError("Selecteer een vacature.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/vacancies/${vacancyId}/candidates`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          candidateIds: props.candidateIds,
          pipelineStage,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        if (res.status === 409) {
          setError(
            payload.alreadyLinked?.length
              ? "Deze kandidaat/kandidaten zijn al aan deze vacature gekoppeld."
              : (payload.error ?? "Koppeling bestaat al"),
          );
        } else if (res.status === 422 && payload.failed?.length) {
          const summary = payload.failed
            .map((row: { candidateId: string; reason: string }) => row.reason)
            .join(" ");
          setError(summary || payload.error || "Geen kandidaten gekoppeld.");
        } else {
          setError(payload.error ?? "Koppelen mislukt");
        }
        return;
      }

      if ((payload.linked ?? 0) === 0) {
        setError("Geen kandidaten gekoppeld.");
        return;
      }

      const parts: string[] = [`${payload.linked} gekoppeld.`];
      if (payload.alreadyLinked?.length > 0) {
        parts.push(`${payload.alreadyLinked.length} had al een koppeling.`);
      }
      if (payload.failed?.length > 0) {
        parts.push(`${payload.failed.length} mislukt.`);
      }
      if (parts.length > 1) {
        setError(parts.join(" "));
      }

      props.onOpenChange(false);
      props.onSuccess?.();
    } catch {
      setError("Netwerkfout.");
    } finally {
      setBusy(false);
    }
  };

  if (!props.open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div
        className="w-full max-w-md rounded-lg border bg-background p-4 shadow-lg space-y-4"
        role="dialog"
        aria-labelledby="link-vacancy-title"
      >
        <div>
          <h2 id="link-vacancy-title" className="text-base font-semibold">
            Koppelen aan vacature
          </h2>
          <p className="text-sm text-muted-foreground">
            {props.candidateIds.length === 1
              ? "Koppel deze kandidaat aan een open vacature."
              : `Koppel ${props.candidateIds.length} geselecteerde kandidaten aan een open vacature.`}
          </p>
        </div>

        <div className="space-y-1">
          <Label>Open vacature</Label>
          <select
            className="h-9 w-full rounded-md border bg-background px-2 text-sm"
            value={vacancyId}
            onChange={(e) => setVacancyId(e.target.value)}
          >
            <option value="">Selecteer vacature…</option>
            {vacancies.map((v) => (
              <option key={v.id} value={v.id}>
                {v.title}
                {v.location ? ` — ${v.location}` : ""}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <Label>Initiële vacaturefase</Label>
          <select
            className="h-9 w-full rounded-md border bg-background px-2 text-sm"
            value={pipelineStage}
            onChange={(e) => setPipelineStage(e.target.value as (typeof INITIAL_STAGES)[number])}
          >
            {INITIAL_STAGES.map((s) => (
              <option key={s} value={s}>
                {vacancyPipelineStageLabel(s)}
              </option>
            ))}
          </select>
        </div>

        {error ? <p className="text-sm text-destructive">{error}</p> : null}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => props.onOpenChange(false)}>
            Annuleren
          </Button>
          <Button type="button" size="sm" disabled={busy} onClick={() => void submit()}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : "Koppelen"}
          </Button>
        </div>
      </div>
    </div>
  );
}