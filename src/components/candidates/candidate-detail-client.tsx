"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, Loader2, Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatCandidateDisplayName } from "@/features/candidates/domain/candidate-display";
import { CandidateCommunicationHistory } from "@/components/candidates/candidate-communication-history";
import { LinkCandidateToVacancyDialog } from "@/components/candidates/link-candidate-to-vacancy-dialog";
import { RecruitmentPipelineBadge } from "@/components/candidates/recruitment-pipeline-badge";
import {
  MATCH_TIER_LABELS,
  RECRUITMENT_STATUSES,
  recruitmentStatusLabel,
} from "@/features/candidates/domain/recruitment-status";
import { vacancyPipelineStageLabel } from "@/features/candidates/domain/vacancy-pipeline-stage";

type DetailPayload = {
  candidate: {
    id: string;
    firstName: string;
    lastName: string;
    candidateCurrentRole: string | null;
    currentEmployer: string | null;
    location: string | null;
    linkedinUrl: string | null;
    summary: string | null;
    sourcingMatchScore: number | null;
    sourcingMatchTier: string | null;
    recruitmentStatus: string;
    notes: string | null;
  };
  vacancies: Array<{
    vacancyId: string;
    vacancyTitle: string;
    vacancyLocation: string | null;
    pipelineStage: string;
    vacancyUnavailable?: boolean;
  }>;
  discoveryProposalIds: string[];
  sourcingInsights: Array<{
    proposalId: string;
    vacancyId: string;
    matchScore: number | null;
    matchTier: string | null;
    matchRationale: string[];
    evidenceConfidence: number | null;
    profileCompleteness: number | null;
    sourceProvider: string | null;
    sourceQuery: string | null;
    serpTitle: string | null;
    serpUrl: string | null;
  }>;
  activities: Array<{ at: string; label: string }>;
};

export function CandidateDetailClient({ candidateId }: { candidateId: string }) {
  const [detail, setDetail] = useState<DetailPayload | null>(null);
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<{ subject: string; bodyText: string; vacancyId: string } | null>(
    null,
  );
  const [savingConcept, setSavingConcept] = useState(false);
  const [historyRefresh, setHistoryRefresh] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/candidates/${candidateId}`);
    const payload = await res.json();
    if (!res.ok) {
      setError(payload.error ?? "Laden mislukt");
      setLoading(false);
      return;
    }
    setDetail(payload);
    setNotes(payload.candidate.notes ?? "");
    setStatus(payload.candidate.recruitmentStatus);
    setLoading(false);
  }, [candidateId]);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    setSaving(true);
    setError(null);
    const res = await fetch(`/api/candidates/${candidateId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recruitmentStatus: status, notes }),
    });
    const payload = await res.json();
    if (!res.ok) {
      setError(payload.error ?? "Opslaan mislukt");
    } else {
      void load();
    }
    setSaving(false);
  };

  const loadDraft = async () => {
    const proposalId = detail?.discoveryProposalIds[0];
    if (!proposalId) {
      setError("Geen gekoppeld discovery-voorstel voor outreach-concept.");
      return;
    }
    const res = await fetch(`/api/candidates/sourcing/proposals/${proposalId}/outreach-draft`, { method: "POST" });
    const payload = await res.json();
    if (!res.ok) {
      setError(payload.error ?? "Concept mislukt");
      return;
    }
    setDraft({
      subject: payload.draft.subject,
      bodyText: payload.draft.bodyText,
      vacancyId: payload.vacancyId,
    });
  };

  const saveConceptToHistory = async () => {
    if (!draft) return;
    setSavingConcept(true);
    setError(null);
    const res = await fetch(`/api/candidates/${candidateId}/communications`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        channel: "linkedin_manual",
        vacancyId: draft.vacancyId,
        subject: draft.subject,
        bodyText: draft.bodyText,
      }),
    });
    const payload = await res.json();
    if (!res.ok) {
      setError(payload.error ?? "Concept opslaan mislukt");
    } else {
      setHistoryRefresh((n) => n + 1);
    }
    setSavingConcept(false);
  };

  if (loading) {
    return <Loader2 className="size-5 animate-spin text-muted-foreground" />;
  }
  if (!detail) {
    return <p className="text-destructive">{error ?? "Kandidaat niet gevonden"}</p>;
  }

  const c = detail.candidate;

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <Card>
          <CardHeader>
            <CardTitle>{formatCandidateDisplayName(c)}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>
              <span className="text-muted-foreground">Functie:</span> {c.candidateCurrentRole ?? "—"}
            </p>
            <p>
              <span className="text-muted-foreground">Werkgever:</span> {c.currentEmployer ?? "—"}
            </p>
            <p>
              <span className="text-muted-foreground">Locatie:</span> {c.location ?? "—"}
            </p>
            {c.linkedinUrl ? (
              <a href={c.linkedinUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                LinkedIn-profiel <ExternalLink className="size-3" />
              </a>
            ) : (
              <p className="text-muted-foreground">LinkedIn: niet beschikbaar</p>
            )}
            <p className="text-muted-foreground whitespace-pre-wrap">{c.summary ?? "Geen samenvatting"}</p>
            <div className="flex flex-wrap gap-2 pt-2">
              {c.sourcingMatchTier ? <Badge variant="outline">{MATCH_TIER_LABELS[c.sourcingMatchTier] ?? c.sourcingMatchTier}</Badge> : null}
              {c.sourcingMatchScore != null ? <Badge variant="secondary">Score {c.sourcingMatchScore}</Badge> : null}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle className="text-base">Vacaturekoppelingen</CardTitle>
            <Button type="button" size="sm" variant="outline" onClick={() => setLinkDialogOpen(true)}>
              Koppelen aan vacature
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {detail.vacancies.length === 0 ? (
              <p className="text-sm text-muted-foreground">Geen pipeline-koppelingen.</p>
            ) : (
              detail.vacancies.map((v) => (
                <div key={v.vacancyId} className="text-sm">
                  {v.vacancyUnavailable ? (
                    <span className="font-medium text-muted-foreground">{v.vacancyTitle}</span>
                  ) : (
                    <Link href={`/vacancies/${v.vacancyId}`} className="font-medium hover:underline">
                      {v.vacancyTitle}
                    </Link>
                  )}
                  <span className="text-muted-foreground">
                    {" "}
                    · {v.vacancyLocation ?? "locatie onbekend"} ·{" "}
                    <RecruitmentPipelineBadge status={v.pipelineStage} />
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Match per vacature (bron)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {(detail.sourcingInsights ?? []).length === 0 ? (
              <p className="text-muted-foreground">Geen discovery-onderbouwing gekoppeld.</p>
            ) : (
              detail.sourcingInsights.map((insight) => (
                <div key={insight.proposalId} className="rounded-md border p-3 space-y-2">
                  <div className="flex flex-wrap gap-2 items-center">
                    <Link href={`/vacancies/${insight.vacancyId}`} className="font-medium hover:underline">
                      Vacature {insight.vacancyId.slice(0, 8)}…
                    </Link>
                    {insight.matchTier ? (
                      <Badge variant="outline">{MATCH_TIER_LABELS[insight.matchTier] ?? insight.matchTier}</Badge>
                    ) : null}
                    {insight.matchScore != null ? <Badge variant="secondary">Score {insight.matchScore}</Badge> : null}
                    {insight.evidenceConfidence != null ? (
                      <Badge variant="outline">
                        Bewijs {Math.round(insight.evidenceConfidence * 100)}%
                      </Badge>
                    ) : null}
                    {insight.profileCompleteness != null ? (
                      <Badge variant="outline">
                        Compleet {Math.round(insight.profileCompleteness * 100)}%
                      </Badge>
                    ) : null}
                    {insight.serpUrl ? (
                      <a href={insight.serpUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline inline-flex gap-1">
                        Bron <ExternalLink className="size-3" />
                      </a>
                    ) : null}
                  </div>
                  {insight.serpTitle ? <p className="text-xs text-muted-foreground">SERP: {insight.serpTitle}</p> : null}
                  {insight.sourceProvider ? (
                    <p className="text-xs text-muted-foreground">
                      Bron: {insight.sourceProvider}
                      {insight.sourceQuery ? ` · query: ${insight.sourceQuery}` : ""}
                    </p>
                  ) : null}
                  <ul className="list-disc pl-4 text-xs text-muted-foreground space-y-1">
                    {insight.matchRationale.map((line) => (
                      <li key={line.slice(0, 40)}>{line}</li>
                    ))}
                  </ul>
                </div>
              ))
            )}
            <p className="text-xs text-muted-foreground">
              Alleen geverifieerde SERP-informatie; onbekende velden zijn geen automatische afwijzing.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-base">Outreach-concept</CardTitle>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                render={
                  <Link
                    href={`/outreach/studio?candidateId=${candidateId}${
                      detail.vacancies[0] ? `&vacancyId=${detail.vacancies[0].vacancyId}` : ""
                    }`}
                  />
                }
              >
                <Sparkles className="size-4" /> AI Outreach Studio
              </Button>
              <Button variant="ghost" size="sm" onClick={() => void loadDraft()}>
                Snel concept
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {draft ? (
              <>
                <Badge variant="secondary">Concept — niet verzonden</Badge>
                <pre className="whitespace-pre-wrap rounded border bg-muted/30 p-3 text-xs">
                  {`${draft.subject}\n\n${draft.bodyText}`}
                </pre>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={savingConcept}
                  onClick={() => void saveConceptToHistory()}
                >
                  {savingConcept ? <Loader2 className="size-4 animate-spin" /> : "Opslaan in communicatiehistorie"}
                </Button>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">Handmatig concept — geen automatische verzending.</p>
            )}
          </CardContent>
        </Card>

        <CandidateCommunicationHistory candidateId={candidateId} refreshKey={historyRefresh} />
      </div>

      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Algemene CRM-status</CardTitle>
            <p className="text-xs text-muted-foreground font-normal">
              Los van vacaturespecifieke fasen in pipeline_entries.
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="pb-1">
              <RecruitmentPipelineBadge variant="crm" status={status} />
            </div>
            <select
              className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              {RECRUITMENT_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {recruitmentStatusLabel(value)}
                </option>
              ))}
            </select>
            <CandidateNotesFields notes={notes} setNotes={setNotes} onSave={() => void save()} saving={saving} />
            {error ? <p className="text-xs text-destructive">{error}</p> : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Activiteiten</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-muted-foreground">
            {detail.activities.map((a) => (
              <p key={`${a.at}-${a.label}`}>
                {new Date(a.at).toLocaleString("nl-NL")} — {a.label}
              </p>
            ))}
          </CardContent>
        </Card>
      </div>

      <LinkCandidateToVacancyDialog
        candidateIds={[candidateId]}
        open={linkDialogOpen}
        onOpenChange={setLinkDialogOpen}
        onSuccess={() => void load()}
      />
    </div>
  );
}

function CandidateNotesFields(props: {
  notes: string;
  setNotes: (v: string) => void;
  onSave: () => void;
  saving: boolean;
}) {
  return (
    <div className="space-y-2">
      <Label>Notities</Label>
      <Textarea value={props.notes} onChange={(e) => props.setNotes(e.target.value)} rows={5} />
      <Button type="button" size="sm" disabled={props.saving} onClick={props.onSave}>
        {props.saving ? <Loader2 className="size-4 animate-spin" /> : "Opslaan"}
      </Button>
    </div>
  );
}