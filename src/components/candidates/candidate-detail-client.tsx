"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, Loader2, Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  MATCH_TIER_LABELS,
  RECRUITMENT_STATUSES,
  recruitmentStatusLabel,
} from "@/features/candidates/domain/recruitment-status";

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
  vacancies: Array<{ vacancyId: string; vacancyTitle: string; vacancyLocation: string | null; pipelineStage: string }>;
  discoveryProposalIds: string[];
  activities: Array<{ at: string; label: string }>;
};

export function CandidateDetailClient({ candidateId }: { candidateId: string }) {
  const [detail, setDetail] = useState<DetailPayload | null>(null);
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
    setDraft(`${payload.draft.subject}\n\n${payload.draft.bodyText}`);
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
            <CardTitle>
              {c.firstName} {c.lastName}
            </CardTitle>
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
          <CardHeader>
            <CardTitle className="text-base">Vacaturekoppelingen</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {detail.vacancies.length === 0 ? (
              <p className="text-sm text-muted-foreground">Geen pipeline-koppelingen.</p>
            ) : (
              detail.vacancies.map((v) => (
                <div key={v.vacancyId} className="text-sm">
                  <Link href={`/vacancies/${v.vacancyId}`} className="font-medium hover:underline">
                    {v.vacancyTitle}
                  </Link>
                  <span className="text-muted-foreground">
                    {" "}
                    · {v.vacancyLocation ?? "locatie onbekend"} · fase {v.pipelineStage}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Outreach-concept</CardTitle>
            <Button variant="ghost" size="sm" onClick={() => void loadDraft()}>
              <Sparkles className="size-4" /> Genereer
            </Button>
          </CardHeader>
          <CardContent>
            {draft ? <pre className="whitespace-pre-wrap rounded border bg-muted/30 p-3 text-xs">{draft}</pre> : (
              <p className="text-xs text-muted-foreground">Handmatig concept — geen automatische verzending.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recruitmentstatus</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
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