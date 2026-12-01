"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ExternalLink, Loader2, Save, Search, Sparkles, ArrowDownAZ, ArrowUpDown } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type VacancyOption = {
  id: string;
  title: string;
  location: string | null;
};

type BudgetSnapshot = {
  targetCandidateCount: number;
  maxCandidates: number;
  maxProviderCallsPerRun: number;
  providerCallsUsed: number;
  successfulProviderCalls: number;
  estimatedResultsFetched: number;
  preferredSearchProvider: string;
};

type Proposal = {
  id: string;
  firstName: string;
  lastName: string;
  candidateCurrentRole: string | null;
  currentEmployer: string | null;
  location: string | null;
  relevantExperience: string | null;
  linkedinUrl: string;
  matchScore: number;
  matchTier?: "strong_match" | "potential_match" | "needs_review";
  matchRationale: string[];
  matchStrongPoints: string[];
  matchRisks: string[];
  matchMissingInfo: string[];
  sourceProvider: string | null;
  sourceQuery: string | null;
  approvalStatus?: string;
  createdAt: string;
};

type RunMeta = {
  id: string;
  status: string;
  queries: string[];
  searchAttempts?: Array<{ query: string; success: boolean; resultCount: number; providerId?: string }>;
};

type SortKey = "match" | "name" | "location";

export function CandidateSourcingClient(props: { initialVacancyId?: string } = {}) {
  const [vacancies, setVacancies] = useState<VacancyOption[]>([]);
  const [vacancyId, setVacancyId] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [additionalTitles, setAdditionalTitles] = useState("Talent Acquisition Specialist");
  const [location, setLocation] = useState("Rotterdam");
  const [skills, setSkills] = useState("recruitment, talent acquisition");
  const [industry, setIndustry] = useState("");
  const [keywords, setKeywords] = useState("");
  const [instructions, setInstructions] = useState("");
  const [loading, setLoading] = useState(false);
  const [bulkSaving, setBulkSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [run, setRun] = useState<RunMeta | null>(null);
  const [budget, setBudget] = useState<BudgetSnapshot | null>(null);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [draftByProposal, setDraftByProposal] = useState<Record<string, string>>({});
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>("match");
  const [sortAsc, setSortAsc] = useState(false);
  const [minScore, setMinScore] = useState(0);
  const [filterText, setFilterText] = useState("");
  const [onlyWithLocation, setOnlyWithLocation] = useState(false);
  const [tierFilter, setTierFilter] = useState<"all" | "strong_match" | "potential_match" | "needs_review">("all");

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/vacancies?status=open&limit=50");
      if (!res.ok) return;
      const payload = (await res.json()) as { vacancies?: VacancyOption[] };
      const rows = payload.vacancies ?? [];
      setVacancies(rows);
      const preferred = props.initialVacancyId
        ? rows.find((r) => r.id === props.initialVacancyId)
        : rows[0];
      if (preferred) {
        setVacancyId(preferred.id);
        setJobTitle(preferred.title);
        if (preferred.location) setLocation(preferred.location);
      }
    })();
  }, [props.initialVacancyId]);

  const onVacancyChange = (id: string) => {
    setVacancyId(id);
    const v = vacancies.find((row) => row.id === id);
    if (v) {
      setJobTitle(v.title);
      if (v.location) setLocation(v.location);
    }
  };

  const runSearch = useCallback(async () => {
    setLoading(true);
    setError(null);
    setProposals([]);
    setRun(null);
    setBudget(null);
    setDraftByProposal({});
    setSelected(new Set());

    try {
      const res = await fetch("/api/candidates/sourcing/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vacancyId,
          jobTitle: jobTitle || undefined,
          additionalJobTitles: additionalTitles
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          location: location || undefined,
          skills: skills
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          industry: industry || undefined,
          keywords: keywords
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          naturalLanguageInstructions: instructions || undefined,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error ?? "Zoeken mislukt");
        return;
      }
      setRun(payload.run);
      setBudget(payload.budget ?? null);
      setProposals(payload.proposals ?? []);
    } catch {
      setError("Netwerkfout bij zoeken.");
    } finally {
      setLoading(false);
    }
  }, [vacancyId, jobTitle, additionalTitles, location, skills, industry, keywords, instructions]);

  const filteredProposals = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    let rows = proposals.filter((p) => p.matchScore >= minScore);
    if (onlyWithLocation) rows = rows.filter((p) => Boolean(p.location));
    if (tierFilter !== "all") rows = rows.filter((p) => (p.matchTier ?? "needs_review") === tierFilter);
    if (q) {
      rows = rows.filter((p) => {
        const blob = [
          p.firstName,
          p.lastName,
          p.candidateCurrentRole,
          p.currentEmployer,
          p.location,
          p.relevantExperience,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return blob.includes(q);
      });
    }
  rows.sort((a, b) => {
      if (sortKey === "match") {
        return sortAsc ? a.matchScore - b.matchScore : b.matchScore - a.matchScore;
      }
      if (sortKey === "name") {
        const an = `${a.lastName} ${a.firstName}`;
        const bn = `${b.lastName} ${b.firstName}`;
        return sortAsc ? an.localeCompare(bn) : bn.localeCompare(an);
      }
      const al = a.location ?? "";
      const bl = b.location ?? "";
      return sortAsc ? al.localeCompare(bl) : bl.localeCompare(al);
    });
    return rows;
  }, [proposals, minScore, filterText, onlyWithLocation, sortKey, sortAsc]);

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selected.size === filteredProposals.length) {
      setSelected(new Set());
      return;
    }
    setSelected(new Set(filteredProposals.map((p) => p.id)));
  };

  const saveProposal = async (proposalId: string, addToShortlist = false) => {
    setError(null);
    setSuccess(null);
    const res = await fetch(`/api/candidates/sourcing/proposals/${proposalId}/save`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ addToShortlist }),
    });
    const payload = await res.json();
    if (!res.ok) {
      setError(payload.error ?? "Opslaan mislukt");
      return;
    }
    setProposals((prev) =>
      prev.map((p) => (p.id === proposalId ? { ...p, approvalStatus: "saved" } : p)),
    );
    setSuccess(
      addToShortlist
        ? "Kandidaat opgeslagen in CRM en toegevoegd aan de shortlist voor deze vacature."
        : payload.alreadySaved
          ? "Kandidaat stond al in CRM — vacaturekoppeling bevestigd."
          : "Kandidaat opgeslagen in CRM (status: Gevonden).",
    );
  };

  const bulkSave = async (addToShortlist = false) => {
    if (selected.size === 0) return;
    setBulkSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/candidates/sourcing/proposals/bulk-save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ proposalIds: [...selected], addToShortlist }),
      });
      const payload = await res.json();
      if (!res.ok && !payload.saved?.length) {
        setError(payload.error ?? "Bulk opslaan mislukt");
        return;
      }
      const savedIds = new Set<string>((payload.saved ?? []).map((s: { proposalId: string }) => s.proposalId));
      setProposals((prev) =>
        prev.map((p) => (savedIds.has(p.id) ? { ...p, approvalStatus: "saved" } : p)),
      );
      setSelected(new Set());
      if (payload.failed?.length) {
        setError(`${payload.failed.length} voorstel(len) niet opgeslagen — controleer CRM-koppeling.`);
      } else {
        setSuccess(
          addToShortlist
            ? `${payload.saved?.length ?? 0} kandidaat/kandidaten opgeslagen en op shortlist gezet.`
            : `${payload.saved?.length ?? 0} kandidaat/kandidaten opgeslagen in CRM.`,
        );
      }
    } catch {
      setError("Netwerkfout bij bulk opslaan.");
    } finally {
      setBulkSaving(false);
    }
  };

  const loadDraft = async (proposalId: string) => {
    const res = await fetch(`/api/candidates/sourcing/proposals/${proposalId}/outreach-draft`, {
      method: "POST",
    });
    const payload = await res.json();
    if (!res.ok) {
      setError(payload.error ?? "Concept mislukt");
      return;
    }
    setDraftByProposal((prev) => ({
      ...prev,
      [proposalId]: `${payload.draft.subject}\n\n${payload.draft.bodyText}\n\n—\n${(payload.draft.warnings ?? []).join(" ")}`,
    }));
    setExpandedId(proposalId);
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Search className="size-5" />
            AI Candidate Sourcing
          </CardTitle>
          <CardDescription>
            LinkedIn x-ray via geautoriseerde zoekproviders (SerpAPI primair). Streef 20–30 unieke profielen per run.
            Geen scraping, geen automatische verzending — menselijke goedkeuring verplicht.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2 md:col-span-2">
            <Label htmlFor="vacancy">Vacature (CRM)</Label>
            <select
              id="vacancy"
              className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              value={vacancyId}
              onChange={(e) => onVacancyChange(e.target.value)}
            >
              {vacancies.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.title}
                  {v.location ? ` — ${v.location}` : ""}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="jobTitle">Functietitel</Label>
            <Input id="jobTitle" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="extraTitles">Extra titels (komma)</Label>
            <Input id="extraTitles" value={additionalTitles} onChange={(e) => setAdditionalTitles(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="location">Locatie</Label>
            <Input id="location" value={location} onChange={(e) => setLocation(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="skills">Skills (komma)</Label>
            <Input id="skills" value={skills} onChange={(e) => setSkills(e.target.value)} />
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label htmlFor="instructions">Aanvullende instructies</Label>
            <Textarea id="instructions" value={instructions} onChange={(e) => setInstructions(e.target.value)} rows={2} />
          </div>
          <div className="md:col-span-2 flex flex-wrap items-center gap-3">
            <Button type="button" onClick={() => void runSearch()} disabled={loading || !vacancyId}>
              {loading ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
              Genereer kandidatenlijst
            </Button>
            <p className="text-xs text-muted-foreground">
              API-budget wordt gelogd per run (configureerbaar via env: max queries / provider calls).
            </p>
          </div>
          {error ? <p className="text-sm text-destructive md:col-span-2">{error}</p> : null}
          {success ? <p className="text-sm text-emerald-700 dark:text-emerald-300 md:col-span-2">{success}</p> : null}
        </CardContent>
      </Card>

      {budget ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">API-budget (deze run)</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2 text-sm md:grid-cols-3">
            <p>
              Provider: <strong>{budget.preferredSearchProvider}</strong> · calls{" "}
              {budget.successfulProviderCalls}/{budget.maxProviderCallsPerRun}
            </p>
            <p>
              Ruwe resultaten: <strong>{budget.estimatedResultsFetched}</strong>
            </p>
            <p>
              Streef / max: <strong>{budget.targetCandidateCount}</strong> · cap{" "}
              <strong>{budget.maxCandidates}</strong> unieke profielen
            </p>
          </CardContent>
        </Card>
      ) : null}

      {proposals.length > 0 ? (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
            <ResultsListHeader count={filteredProposals.length} total={proposals.length} run={run} />
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={selected.size === 0 || bulkSaving}
                onClick={() => void bulkSave(false)}
              >
                {bulkSaving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                Opslaan in CRM ({selected.size})
              </Button>
              <Button
                variant="default"
                size="sm"
                disabled={selected.size === 0 || bulkSaving}
                onClick={() => void bulkSave(true)}
              >
                Shortlist ({selected.size})
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-3 items-end">
              <div className="space-y-1">
                <Label className="text-xs">Zoek in lijst</Label>
                <Input className="h-8 w-48" value={filterText} onChange={(e) => setFilterText(e.target.value)} placeholder="Naam, rol, werkgever…" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Min. match</Label>
                <Input
                  className="h-8 w-20"
                  type="number"
                  min={0}
                  max={100}
                  value={minScore}
                  onChange={(e) => setMinScore(Number(e.target.value) || 0)}
                />
              </div>
              <label className="flex items-center gap-2 text-xs">
                <input type="checkbox" checked={onlyWithLocation} onChange={(e) => setOnlyWithLocation(e.target.checked)} />
                Alleen met locatie in SERP
              </label>
              <select
                className="h-8 rounded-md border bg-background px-2 text-xs"
                value={tierFilter}
                onChange={(e) => setTierFilter(e.target.value as typeof tierFilter)}
              >
                <option value="all">Alle categorieën</option>
                <option value="strong_match">Strong match</option>
                <option value="potential_match">Potential match</option>
                <option value="needs_review">Needs review</option>
              </select>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  if (sortKey === "match") setSortAsc(!sortAsc);
                  else {
                    setSortKey("match");
                    setSortAsc(false);
                  }
                }}
              >
                <ArrowUpDown className="size-4" />
                Score
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSortKey("name");
                  setSortAsc(!sortAsc);
                }}
              >
                <ArrowDownAZ className="size-4" />
                Naam
              </Button>
            </div>

            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="p-2 w-8">
                      <input
                        type="checkbox"
                        checked={selected.size === filteredProposals.length && filteredProposals.length > 0}
                        onChange={toggleSelectAll}
                        aria-label="Selecteer alles"
                      />
                    </th>
                    <th className="p-2">Kandidaat</th>
                    <th className="p-2">Rol</th>
                    <th className="p-2">Werkgever</th>
                    <th className="p-2">Locatie</th>
                    <th className="p-2">Match</th>
                    <th className="p-2">Bron</th>
                    <th className="p-2" />
                  </tr>
                </thead>
                <tbody>
                  {filteredProposals.map((p) => (
                    <ProposalTableRow
                      key={p.id}
                      proposal={p}
                      selected={selected.has(p.id)}
                      expanded={expandedId === p.id}
                      draftText={draftByProposal[p.id]}
                      onToggle={() => toggleSelect(p.id)}
                      onExpand={() => setExpandedId(expandedId === p.id ? null : p.id)}
                      onSave={() => void saveProposal(p.id, false)}
                      onShortlist={() => void saveProposal(p.id, true)}
                      onDraft={() => void loadDraft(p.id)}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

function ResultsListHeader(props: { count: number; total: number; run: RunMeta | null }) {
  return (
    <div>
      <CardTitle className="text-base">
        Kandidaten ({props.count}
        {props.count !== props.total ? ` van ${props.total}` : ""})
      </CardTitle>
      {props.run ? (
        <CardDescription>
          Run {props.run.id.slice(0, 8)} · {props.run.status}
        </CardDescription>
      ) : null}
    </div>
  );
}

function TierBadge(props: { tier?: Proposal["matchTier"] }) {
  const tier = props.tier ?? "needs_review";
  const label =
    tier === "strong_match" ? "Strong match" : tier === "potential_match" ? "Potential match" : "Needs review";
  const variant = tier === "strong_match" ? "default" : tier === "potential_match" ? "secondary" : "outline";
  return (
    <Badge variant={variant} className="text-[10px] font-normal">
      {label}
    </Badge>
  );
}

function ProposalTableRow(props: {
  proposal: Proposal;
  selected: boolean;
  expanded: boolean;
  draftText?: string;
  onToggle: () => void;
  onExpand: () => void;
  onSave: () => void;
  onShortlist: () => void;
  onDraft: () => void;
}) {
  const p = props.proposal;
  return (
    <>
      <tr className="border-t align-top hover:bg-muted/30">
        <td className="p-2">
          <input type="checkbox" checked={props.selected} onChange={props.onToggle} aria-label="Selecteer kandidaat" />
        </td>
        <td className="p-2 font-medium">
          {p.firstName} {p.lastName}
          {p.approvalStatus === "saved" ? (
            <Badge variant="outline" className="ml-2 text-[10px]">
              CRM
            </Badge>
          ) : null}
        </td>
        <td className="p-2 text-muted-foreground">{p.candidateCurrentRole ?? "—"}</td>
        <td className="p-2 text-muted-foreground">{p.currentEmployer ?? "—"}</td>
        <td className="p-2">{p.location ?? "—"}</td>
        <td className="p-2 space-y-1">
          <TierBadge tier={p.matchTier} />
          <Badge variant="secondary">{p.matchScore}</Badge>
        </td>
        <td className="p-2 text-xs text-muted-foreground">{p.sourceProvider ?? "—"}</td>
        <td className="p-2">
          <div className="flex flex-wrap gap-1">
            <a
              href={p.linkedinUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-7 items-center rounded-md border px-2 text-xs hover:bg-muted"
            >
              <ExternalLink className="size-3" />
            </a>
            <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={props.onExpand}>
              Details
            </Button>
            <Button variant="secondary" size="sm" className="h-7 px-2 text-xs" onClick={props.onSave}>
              CRM
            </Button>
            <Button variant="default" size="sm" className="h-7 px-2 text-xs" onClick={props.onShortlist}>
              Shortlist
            </Button>
            <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={props.onDraft}>
              <Sparkles className="size-3" />
            </Button>
          </div>
        </td>
      </tr>
      {props.expanded ? (
        <tr className="border-t bg-muted/20">
          <td colSpan={8} className="p-4 space-y-2 text-sm">
            {p.relevantExperience ? (
              <p>
                <span className="font-medium">Ervaring (SERP):</span> {p.relevantExperience}
              </p>
            ) : (
              <p className="text-muted-foreground">Ervaring: niet bevestigd in openbare bron.</p>
            )}
            <ul className="list-disc pl-5 text-muted-foreground">
              {p.matchRationale.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            {p.matchMissingInfo.length > 0 ? (
              <p className="text-xs">Onbekend: {p.matchMissingInfo.join(", ")}</p>
            ) : null}
            {p.sourceQuery ? (
              <p className="font-mono text-xs text-muted-foreground">Query: {p.sourceQuery}</p>
            ) : null}
            {props.draftText ? (
              <pre className="whitespace-pre-wrap rounded border bg-background p-3 text-xs">{props.draftText}</pre>
            ) : null}
          </td>
        </tr>
      ) : null}
    </>
  );
}