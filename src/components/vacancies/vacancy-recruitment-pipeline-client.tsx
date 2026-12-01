"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";

import { MatchTierBadge } from "@/components/candidates/match-tier-badge";
import { RecruitmentPipelineBadge } from "@/components/candidates/recruitment-pipeline-badge";
import { buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatCandidateDisplayName } from "@/features/candidates/domain/candidate-display";
import {
  type VacancyPipelineStage,
  VACANCY_PIPELINE_STAGES_ORDERED,
  normalizeVacancyPipelineStage,
  vacancyPipelineStageLabel,
} from "@/features/candidates/domain/vacancy-pipeline-stage";
import { cn } from "@/lib/utils";

type VacancyCrmRow = {
  id: string;
  firstName: string;
  lastName: string;
  candidateCurrentRole: string | null;
  currentEmployer: string | null;
  linkedinUrl: string | null;
  sourcingMatchScore: number | null;
  sourcingMatchTier: string | null;
  notes: string | null;
  primaryVacancy: {
    pipelineStage: string;
    linkedAt: string;
  } | null;
};

export function VacancyRecruitmentPipelineClient(props: {
  vacancyId: string;
  vacancyTitle: string;
  initialItems: VacancyCrmRow[];
  initialTotal: number;
}) {
  const [rows, setRows] = useState(props.initialItems);
  const [total, setTotal] = useState(props.initialTotal);
  const [stageFilter, setStageFilter] = useState<string>("");
  const [shortlistOnly, setShortlistOnly] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    let out = [...rows];
    if (shortlistOnly) {
      out = out.filter(
        (r) => normalizeVacancyPipelineStage(r.primaryVacancy?.pipelineStage) === "shortlisted",
      );
    }
    if (stageFilter) {
      out = out.filter(
        (r) => normalizeVacancyPipelineStage(r.primaryVacancy?.pipelineStage) === stageFilter,
      );
    }
    return out;
  }, [rows, shortlistOnly, stageFilter]);

  const reload = useCallback(async () => {
    const params = new URLSearchParams();
    params.set("vacancyId", props.vacancyId);
    params.set("limit", "200");
    const res = await fetch(`/api/candidates?savedOnly=1&${params.toString()}`);
    const payload = await res.json();
    if (res.ok) {
      setRows(payload.items ?? []);
      setTotal(payload.total ?? 0);
    }
  }, [props.vacancyId]);

  const updateStage = async (candidateId: string, pipelineStage: VacancyPipelineStage) => {
    setBusyId(candidateId);
    setError(null);
    try {
    const res = await fetch(`/api/vacancies/${props.vacancyId}/candidates/${candidateId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pipelineStage }),
    });
    const payload = await res.json();
    if (!res.ok) {
      setError(payload.error ?? "Status wijzigen mislukt");
      return;
    }
    setRows((prev) =>
      prev.map((row) =>
        row.id === candidateId
          ? {
              ...row,
              primaryVacancy: row.primaryVacancy
                ? { ...row.primaryVacancy, pipelineStage: payload.pipelineStage ?? pipelineStage }
                : { pipelineStage, linkedAt: new Date().toISOString() },
            }
          : row,
      ),
    );
    } finally {
      setBusyId(null);
    }
  };

  const saveNotes = async (candidateId: string, notes: string) => {
    setBusyId(candidateId);
    setError(null);
    try {
      const res = await fetch(`/api/vacancies/${props.vacancyId}/candidates/${candidateId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error ?? "Notities opslaan mislukt");
        return;
      }
      setRows((prev) => prev.map((row) => (row.id === candidateId ? { ...row, notes: payload.notes } : row)));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="hf-surface space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">Recruitmentpipeline — {props.vacancyTitle}</h2>
          <p className="text-xs text-muted-foreground">
            {total} gekoppelde kandidaat/kandidaten · status per vacature
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/candidates?tab=sourcing&vacancyId=${props.vacancyId}`}
            className={cn(buttonVariants({ variant: "default", size: "sm" }))}
          >
            Nieuwe sourcing
          </Link>
          <Link
            href={`/candidates?tab=saved&vacancyId=${props.vacancyId}`}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            Volledig CRM
          </Link>
          <button
            type="button"
            className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
            onClick={() => void reload()}
          >
            Vernieuwen
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label className="text-xs">Filter status</Label>
          <select
            className="h-8 rounded-md border bg-background px-2 text-xs"
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
          >
            <option value="">Alle fasen</option>
            {VACANCY_PIPELINE_STAGES_ORDERED.map((stage) => (
              <option key={stage} value={stage}>
                {vacancyPipelineStageLabel(stage)}
              </option>
            ))}
          </select>
        </div>
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={shortlistOnly}
            onChange={(e) => setShortlistOnly(e.target.checked)}
          />
          Alleen shortlist
        </label>
      </div>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      {filtered.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Geen kandidaten voor deze selectie. Start sourcing of sla kandidaten op vanuit de discovery-lijst.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="hf-data-table w-full">
            <thead>
              <tr>
                <th className="p-2 text-left">Kandidaat</th>
                <th className="p-2 text-left">Functie</th>
                <th className="p-2 text-left">Match</th>
                <th className="p-2 text-left">Fase</th>
                <th className="p-2 text-left">Notities</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => {
                const stage = normalizeVacancyPipelineStage(c.primaryVacancy?.pipelineStage);
                return (
                  <tr key={c.id} className="border-t align-top">
                    <td className="p-2">
                      <Link href={`/candidates/${c.id}`} className="font-medium hover:underline">
                        {formatCandidateDisplayName(c)}
                      </Link>
                    </td>
                    <td className="p-2 text-sm text-muted-foreground">
                      {c.candidateCurrentRole ?? "—"}
                      {c.currentEmployer ? ` · ${c.currentEmployer}` : ""}
                    </td>
                    <td className="p-2 space-x-1">
                      <MatchTierBadge tier={c.sourcingMatchTier} />
                      {c.sourcingMatchScore != null ? (
                        <span className="text-xs text-muted-foreground">{c.sourcingMatchScore}</span>
                      ) : null}
                    </td>
                    <td className="p-2">
                      <PipelineStageCell
                        candidateId={c.id}
                        stage={stage}
                        busy={busyId === c.id}
                        onChange={(next: VacancyPipelineStage) => void updateStage(c.id, next)}
                      />
                    </td>
                    <td className="p-2 min-w-[12rem]">
                      <NotesCell
                        candidateId={c.id}
                        initialNotes={c.notes ?? ""}
                        busy={busyId === c.id}
                        onSave={(text) => void saveNotes(c.id, text)}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function PipelineStageCell(props: {
  candidateId: string;
  stage: VacancyPipelineStage;
  busy: boolean;
  onChange: (stage: VacancyPipelineStage) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <RecruitmentPipelineBadge status={props.stage} />
      <select
        className="h-8 max-w-[9rem] rounded-md border bg-background px-1 text-xs"
        value={props.stage}
        disabled={props.busy}
        onChange={(e) => props.onChange(e.target.value as VacancyPipelineStage)}
        aria-label={`Wijzig fase voor kandidaat ${props.candidateId}`}
      >
        {VACANCY_PIPELINE_STAGES_ORDERED.map((s) => (
          <option key={s} value={s}>
            {vacancyPipelineStageLabel(s)}
          </option>
        ))}
      </select>
      {props.busy ? <Loader2 className="size-3 animate-spin text-muted-foreground" /> : null}
    </div>
  );
}

function NotesCell(props: {
  candidateId: string;
  initialNotes: string;
  busy: boolean;
  onSave: (notes: string) => void;
}) {
  const [value, setValue] = useState(props.initialNotes);
  return (
    <div className="space-y-1">
      <Textarea
        value={value}
        rows={2}
        className="min-h-0 text-xs"
        disabled={props.busy}
        onChange={(e) => setValue(e.target.value)}
      />
      <button
        type="button"
        className="text-xs text-primary hover:underline"
        disabled={props.busy}
        onClick={() => props.onSave(value)}
      >
        Opslaan
      </button>
    </div>
  );
}