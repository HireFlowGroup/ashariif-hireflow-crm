"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { ExternalLink, Loader2, Merge, Search } from "lucide-react";

import { LinkCandidateToVacancyDialog } from "@/components/candidates/link-candidate-to-vacancy-dialog";
import { MatchTierBadge } from "@/components/candidates/match-tier-badge";
import { RecruitmentPipelineBadge } from "@/components/candidates/recruitment-pipeline-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCandidateDisplayName, isPlaceholderCandidateName } from "@/features/candidates/domain/candidate-display";
import {
  MATCH_TIER_LABELS,
  RECRUITMENT_STATUSES,
  recruitmentStatusLabel,
} from "@/features/candidates/domain/recruitment-status";
import {
  VACANCY_PIPELINE_STAGES_ORDERED,
  vacancyPipelineStageLabel,
} from "@/features/candidates/domain/vacancy-pipeline-stage";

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
  updatedAt: string;
  primaryVacancy: {
    vacancyId: string;
    vacancyTitle: string;
    vacancyLocation: string | null;
    pipelineStage?: string;
  } | null;
  vacancyLinkCount?: number;
};

type DuplicateGroup = {
  groupKey: string;
  candidateIds: string[];
  displayName: string;
  linkedinUrl: string | null;
};

type Filters = {
  search: string;
  location: string;
  vacancyId: string;
  recruitmentStatus: string;
  matchTier: string;
  minMatchScore: string;
  sort: string;
  shortlistOnly: boolean;
  pipelineStage: string;
};

type VacancyOption = { id: string; title: string; location: string | null };

const defaultFilters: Filters = {
  search: "",
  location: "",
  vacancyId: "",
  recruitmentStatus: "",
  matchTier: "",
  minMatchScore: "",
  sort: "score_desc",
  shortlistOnly: false,
  pipelineStage: "",
};

export function SavedCandidatesClient(props: { initialVacancyId?: string }) {
  const [rows, setRows] = useState<CrmRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<Filters>({
    ...defaultFilters,
    vacancyId: props.initialVacancyId ?? "",
  });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkStatus, setBulkStatus] = useState<string>("selected");
  const [duplicates, setDuplicates] = useState<DuplicateGroup[]>([]);
  const [mergePrimary, setMergePrimary] = useState<string>("");
  const [actionBusy, setActionBusy] = useState(false);
  const [vacancies, setVacancies] = useState<VacancyOption[]>([]);
  const [bulkPipelineStage, setBulkPipelineStage] = useState<string>("shortlisted");
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/vacancies?status=open&limit=100");
      if (!res.ok) return;
      const payload = (await res.json()) as { vacancies?: VacancyOption[] };
      setVacancies(payload.vacancies ?? []);
    })();
  }, []);

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    params.set("savedOnly", "1");
    params.set("limit", "200");
    params.set("hideUnverifiedNames", "1");
    if (filters.vacancyId) params.set("vacancyId", filters.vacancyId);
    if (filters.search.trim()) params.set("search", filters.search.trim());
    if (filters.location.trim()) params.set("location", filters.location.trim());
    if (filters.recruitmentStatus) params.set("recruitmentStatus", filters.recruitmentStatus);
    if (filters.matchTier) params.set("matchTier", filters.matchTier);
    if (filters.minMatchScore) params.set("minMatchScore", filters.minMatchScore);
    if (filters.sort) params.set("sort", filters.sort);
    if (filters.shortlistOnly) params.set("shortlistOnly", "1");
    if (filters.pipelineStage) params.set("pipelineStage", filters.pipelineStage);
    return params.toString();
  }, [filters]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [listRes, dupRes] = await Promise.all([
        fetch(`/api/candidates?${queryString}`),
        fetch("/api/candidates/duplicates"),
      ]);
      const payload = await listRes.json();
      const dupPayload = await dupRes.json();
      if (!listRes.ok) {
        setError(payload.error ?? "Laden mislukt");
        return;
      }
      setRows(payload.items ?? []);
      setTotal(payload.total ?? 0);
      setDuplicates(dupRes.ok ? (dupPayload.groups ?? []) : []);
    } catch {
      setError("Netwerkfout.");
    } finally {
      setLoading(false);
    }
  }, [queryString]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (selected.size === rows.length) setSelected(new Set());
    else setSelected(new Set(rows.map((r) => r.id)));
  };

  const runBulkStatus = async () => {
    if (selected.size === 0) return;
    setActionBusy(true);
    try {
      const bulkBody = filters.vacancyId
        ? {
            candidateIds: [...selected],
            vacancyId: filters.vacancyId,
            pipelineStage: bulkPipelineStage,
          }
        : { candidateIds: [...selected], recruitmentStatus: bulkStatus };

      const res = await fetch("/api/candidates/bulk", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bulkBody),
      });
      if (!res.ok) {
        const body = await res.json();
        setError(body.error ?? "Bulk update mislukt");
        return;
      }
      setSelected(new Set());
      await load();
    } finally {
      setActionBusy(false);
    }
  };

  const runMerge = async () => {
    if (!mergePrimary) return;
    const group = duplicates.find((g) => g.candidateIds.includes(mergePrimary));
    const mergeIds = group?.candidateIds.filter((id) => id !== mergePrimary) ?? [];
    if (mergeIds.length === 0) return;
    setActionBusy(true);
    try {
      const res = await fetch("/api/candidates/merge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ primaryId: mergePrimary, mergeIds }),
      });
      const body = await res.json();
      if (!res.ok) {
        setError(body.error ?? "Samenvoegen mislukt");
        return;
      }
      setMergePrimary("");
      await load();
    } finally {
      setActionBusy(false);
    }
  };

  if (loading) {
    return (
      <p className="text-sm text-muted-foreground flex items-center gap-2">
        <Loader2 className="size-4 animate-spin" /> Kandidaten laden…
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {total} kandidaat/kandidaten in CRM (zonder onbevestigde placeholder-namen).
      </p>

      <div className="hf-surface grid gap-3 p-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="space-y-1">
          <Label htmlFor="crm-search">Zoeken</Label>
          <div className="relative">
            <Search className="absolute left-2 top-2.5 size-4 text-muted-foreground" />
            <Input
              id="crm-search"
              className="pl-8"
              placeholder="Naam, functie, werkgever…"
              value={filters.search}
              onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
            />
          </div>
        </div>
        <div className="space-y-1">
          <Label>Locatie</Label>
          <Input
            value={filters.location}
            onChange={(e) => setFilters((f) => ({ ...f, location: e.target.value }))}
            placeholder="Rotterdam"
          />
        </div>
        <div className="space-y-1">
          <Label>Vacature</Label>
          <select
            className="h-9 w-full rounded-md border bg-background px-2 text-sm"
            value={filters.vacancyId}
            onChange={(e) => setFilters((f) => ({ ...f, vacancyId: e.target.value }))}
          >
            <option value="">Alle vacatures</option>
            {vacancies.map((v) => (
              <option key={v.id} value={v.id}>
                {v.title}
                {v.location ? ` — ${v.location}` : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <Label>Sortering</Label>
          <select
            className="h-9 w-full rounded-md border bg-background px-2 text-sm"
            value={filters.sort}
            onChange={(e) => setFilters((f) => ({ ...f, sort: e.target.value }))}
          >
            <option value="score_desc">Matchscore (hoog → laag)</option>
            <option value="score_asc">Matchscore (laag → hoog)</option>
            <option value="updated_desc">Laatst bijgewerkt</option>
            <option value="updated_asc">Oudste eerst</option>
          </select>
        </div>
        <div className="space-y-1">
          <Label>{filters.vacancyId ? "Pipelinefase" : "CRM-status"}</Label>
          <select
            className="h-9 w-full rounded-md border bg-background px-2 text-sm"
            value={filters.vacancyId ? filters.pipelineStage : filters.recruitmentStatus}
            onChange={(e) =>
              setFilters((f) =>
                f.vacancyId
                  ? { ...f, pipelineStage: e.target.value, recruitmentStatus: "" }
                  : { ...f, recruitmentStatus: e.target.value, pipelineStage: "" },
              )
            }
          >
            <option value="">Alle</option>
            {filters.vacancyId
              ? VACANCY_PIPELINE_STAGES_ORDERED.map((s) => (
                  <option key={s} value={s}>
                    {vacancyPipelineStageLabel(s)}
                  </option>
                ))
              : RECRUITMENT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {recruitmentStatusLabel(s)}
                  </option>
                ))}
          </select>
        </div>
        <div className="space-y-1">
          <Label>Matchcategorie</Label>
          <select
            className="h-9 w-full rounded-md border bg-background px-2 text-sm"
            value={filters.matchTier}
            onChange={(e) => setFilters((f) => ({ ...f, matchTier: e.target.value }))}
          >
            <option value="">Alle</option>
            <option value="strong_match">Strong match</option>
            <option value="potential_match">Potential match</option>
            <option value="needs_review">Needs review</option>
          </select>
        </div>
        <div className="space-y-1">
          <Label>Min. score</Label>
          <Input
            type="number"
            min={0}
            max={100}
            value={filters.minMatchScore}
            onChange={(e) => setFilters((f) => ({ ...f, minMatchScore: e.target.value }))}
          />
        </div>
        <div className="flex items-end gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => void load()}>
            Vernieuwen
          </Button>
          <Button
            type="button"
            variant={filters.shortlistOnly ? "default" : "outline"}
            size="sm"
            onClick={() => setFilters((f) => ({ ...f, shortlistOnly: !f.shortlistOnly }))}
          >
            Shortlist
          </Button>
        </div>
      </div>

      {duplicates.length > 0 ? (
        <DuplicatesPanel
          groups={duplicates}
          mergePrimary={mergePrimary}
          setMergePrimary={setMergePrimary}
          onMerge={() => void runMerge()}
          busy={actionBusy}
        />
      ) : null}

      {selected.size > 0 ? (
        <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/30 p-3">
          <span className="text-sm">{selected.size} geselecteerd</span>
          <Button type="button" size="sm" variant="outline" onClick={() => setLinkDialogOpen(true)}>
            Koppelen aan vacature
          </Button>
          <select
            className="h-8 rounded-md border bg-background px-2 text-sm"
            value={filters.vacancyId ? bulkPipelineStage : bulkStatus}
            onChange={(e) =>
              filters.vacancyId
                ? setBulkPipelineStage(e.target.value)
                : setBulkStatus(e.target.value)
            }
          >
            {filters.vacancyId
              ? VACANCY_PIPELINE_STAGES_ORDERED.map((s) => (
                  <option key={s} value={s}>
                    {vacancyPipelineStageLabel(s)}
                  </option>
                ))
              : RECRUITMENT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {recruitmentStatusLabel(s)}
                  </option>
                ))}
          </select>
          <Button type="button" size="sm" disabled={actionBusy} onClick={() => void runBulkStatus()}>
            Status toepassen
          </Button>
        </div>
      ) : null}

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      <div className="hf-surface overflow-x-auto p-0">
        <table className="hf-data-table">
          <thead>
            <tr>
              <th className="p-2 w-8">
                <input type="checkbox" checked={selected.size === rows.length && rows.length > 0} onChange={toggleAll} />
              </th>
              <th className="p-2">Naam</th>
              <th className="p-2">Functie</th>
              <th className="p-2">Werkgever</th>
              <th className="p-2">Locatie</th>
              <th className="p-2">Match</th>
              <th className="p-2">Vacature</th>
              <th className="p-2">Vacaturefase</th>
              <th className="p-2">CRM-status</th>
              <th className="p-2">Notities</th>
              <th className="p-2" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const displayName = formatCandidateDisplayName(row);
              const unverified = isPlaceholderCandidateName(row.firstName, row.lastName);
              return (
                <tr key={row.id} className="border-t align-top hover:bg-muted/30">
                  <td className="p-2">
                    <input type="checkbox" checked={selected.has(row.id)} onChange={() => toggleSelect(row.id)} />
                  </td>
                  <td className="p-2 font-medium">
                    <Link href={`/candidates/${row.id}`} className="hover:underline">
                      {displayName}
                    </Link>
                    {unverified ? (
                      <Badge variant="outline" className="ml-1 text-[10px]">
                        SERP onbevestigd
                      </Badge>
                    ) : null}
                  </td>
                  <td className="p-2 text-muted-foreground">{row.candidateCurrentRole ?? "—"}</td>
                  <td className="p-2 text-muted-foreground">{row.currentEmployer ?? "—"}</td>
                  <td className="p-2">{row.location ?? "—"}</td>
                  <td className="p-2 space-y-1">
                  <MatchTierBadge tier={row.sourcingMatchTier} />
                    {row.sourcingMatchScore != null ? <Badge variant="secondary">{row.sourcingMatchScore}</Badge> : "—"}
                  </td>
                  <td className="p-2">
                    {row.primaryVacancy ? (
                      <div>
                        <Link href={`/vacancies/${row.primaryVacancy.vacancyId}`} className="hover:underline">
                          {row.primaryVacancy.vacancyTitle}
                        </Link>
                        {!filters.vacancyId && (row.vacancyLinkCount ?? 0) > 1 ? (
                          <span className="block text-xs text-muted-foreground">
                            +{(row.vacancyLinkCount ?? 0) - 1} andere vacature
                            {(row.vacancyLinkCount ?? 0) - 1 > 1 ? "s" : ""}
                          </span>
                        ) : null}
                      </div>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="p-2">
                    <RecruitmentPipelineBadge variant="vacancy" status={row.primaryVacancy?.pipelineStage} />
                  </td>
                  <td className="p-2">
                    <RecruitmentPipelineBadge variant="crm" status={row.recruitmentStatus} />
                  </td>
                  <td className="p-2 max-w-[160px] truncate text-xs text-muted-foreground">{row.notes ?? "—"}</td>
                  <td className="p-2">
                    {row.linkedinUrl ? (
                      <a
                        href={row.linkedinUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-7 items-center rounded-md border px-2 hover:bg-muted"
                        title="Open LinkedIn-bron"
                      >
                        <ExternalLink className="size-3" />
                      </a>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {rows.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">Geen kandidaten voor deze filters.</p>
        ) : null}
      </div>

      <LinkCandidateToVacancyDialog
        candidateIds={[...selected]}
        open={linkDialogOpen}
        onOpenChange={setLinkDialogOpen}
        onSuccess={() => {
          setSelected(new Set());
          void load();
        }}
      />
    </div>
  );
}

function DuplicatesPanel(props: {
  groups: DuplicateGroup[];
  mergePrimary: string;
  setMergePrimary: (v: string) => void;
  onMerge: () => void;
  busy: boolean;
}) {
  return (
    <div className="rounded-md border border-amber-500/40 bg-amber-500/5 p-4 space-y-3">
      <div className="flex items-center gap-2 text-sm font-medium">
        <Merge className="size-4" /> Mogelijke dubbele records ({props.groups.length})
      </div>
      <ul className="text-sm space-y-1">
        {props.groups.map((g) => (
          <li key={g.groupKey}>
            {g.displayName} — {g.candidateIds.length} records ({g.candidateIds.map((id) => id.slice(0, 8)).join(", ")}…)
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        Kies een primaire kandidaat; secundaire records worden gearchiveerd (niet verwijderd). Pipeline en proposals
        worden overgezet.
      </p>
      <div className="flex flex-wrap gap-2 items-center">
        <select
          className="h-8 rounded-md border bg-background px-2 text-sm"
          value={props.mergePrimary}
          onChange={(e) => props.setMergePrimary(e.target.value)}
        >
          <option value="">Primaire kandidaat…</option>
          {props.groups.flatMap((g) => g.candidateIds).map((id) => (
            <option key={id} value={id}>
              {id.slice(0, 8)}…
            </option>
          ))}
        </select>
        <Button type="button" size="sm" disabled={!props.mergePrimary || props.busy} onClick={props.onMerge}>
          Samenvoegen (controle)
        </Button>
      </div>
    </div>
  );
}