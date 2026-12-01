"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Copy,
  Loader2,
  RefreshCw,
  Save,
  Send,
  Sparkles,
  UserRound,
} from "lucide-react";

import { WorkspacePage } from "@/components/layout/workspace-page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  CHANNEL_LABELS,
  DELIVERY_STATUS_LABELS,
  type CandidateCommunicationChannel,
} from "@/features/candidate-communications/domain/types";
import {
  OUTREACH_STUDIO_LOCALE_LABELS,
  OUTREACH_STUDIO_TONE_LABELS,
  type OutreachStudioLocale,
  type OutreachStudioTone,
} from "@/features/outreach-studio/domain/types";

type CandidateRow = {
  id: string;
  firstName: string;
  lastName: string;
  candidateCurrentRole: string | null;
};

type VacancyLink = {
  vacancyId: string;
  vacancyTitle: string;
  vacancyLocation: string | null;
};

type HistoryItem = {
  id: string;
  channel: CandidateCommunicationChannel;
  deliveryStatus: keyof typeof DELIVERY_STATUS_LABELS;
  subject: string;
  bodyText: string;
  sentAt: string | null;
  createdAt: string;
};

export function OutreachStudioClient({
  initialCandidateId,
  initialVacancyId,
}: {
  initialCandidateId?: string;
  initialVacancyId?: string;
}) {
  const [search, setSearch] = useState("");
  const [candidates, setCandidates] = useState<CandidateRow[]>([]);
  const [candidateId, setCandidateId] = useState(initialCandidateId ?? "");
  const [vacancyId, setVacancyId] = useState(initialVacancyId ?? "");
  const [vacancies, setVacancies] = useState<VacancyLink[]>([]);
  const [channel, setChannel] = useState<CandidateCommunicationChannel>("linkedin_manual");
  const [locale, setLocale] = useState<OutreachStudioLocale>("nl");
  const [tone, setTone] = useState<OutreachStudioTone>("professional");
  const [subject, setSubject] = useState("");
  const [bodyText, setBodyText] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);
  const [factsUsed, setFactsUsed] = useState<string[]>([]);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [marking, setMarking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copyOk, setCopyOk] = useState(false);
  const [historyRefresh, setHistoryRefresh] = useState(0);

  const loadCandidates = useCallback(async () => {
    setLoadingCandidates(true);
    const params = new URLSearchParams({ limit: "30", search: search.trim() });
    const res = await fetch(`/api/candidates?${params}`);
    const payload = await res.json();
    if (res.ok) {
      setCandidates(
        (payload.items ?? []).map((c: CandidateRow) => ({
          id: c.id,
          firstName: c.firstName,
          lastName: c.lastName,
          candidateCurrentRole: c.candidateCurrentRole ?? null,
        })),
      );
    }
    setLoadingCandidates(false);
  }, [search]);

  const loadCandidateContext = useCallback(async (id: string) => {
    if (!id) return;
    const res = await fetch(`/api/candidates/${id}`);
    const payload = await res.json();
    if (!res.ok) {
      setError(payload.error ?? "Kandidaat laden mislukt");
      return;
    }
    const links: VacancyLink[] = (payload.vacancies ?? []).map((v: VacancyLink) => ({
      vacancyId: v.vacancyId,
      vacancyTitle: v.vacancyTitle,
      vacancyLocation: v.vacancyLocation,
    }));
    setVacancies(links);
    if (!vacancyId && links[0]) setVacancyId(links[0].vacancyId);
    if (initialVacancyId && links.some((l) => l.vacancyId === initialVacancyId)) {
      setVacancyId(initialVacancyId);
    }
  }, [initialVacancyId, vacancyId]);

  const loadHistory = useCallback(async () => {
    if (!candidateId) return;
    const qs = vacancyId ? `?vacancyId=${vacancyId}` : "";
    const res = await fetch(`/api/candidates/${candidateId}/communications${qs}`);
    const payload = await res.json();
    if (res.ok) setHistory(payload.items ?? []);
  }, [candidateId, vacancyId]);

  useEffect(() => {
    void loadCandidates();
  }, [loadCandidates]);

  useEffect(() => {
    if (candidateId) {
      void loadCandidateContext(candidateId);
      void loadHistory();
    }
  }, [candidateId, loadCandidateContext, loadHistory, historyRefresh]);

  useEffect(() => {
    if (initialCandidateId) setCandidateId(initialCandidateId);
  }, [initialCandidateId]);

  const selectedCandidate = useMemo(
    () => candidates.find((c) => c.id === candidateId),
    [candidates, candidateId],
  );

  const generate = async () => {
    if (!candidateId || !vacancyId) {
      setError("Selecteer een kandidaat en vacature.");
      return;
    }
    setGenerating(true);
    setError(null);
    setSavedId(null);
    const res = await fetch("/api/outreach-studio/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ candidateId, vacancyId, channel, locale, tone }),
    });
    const payload = await res.json();
    if (!res.ok) {
      setError(payload.error ?? "Genereren mislukt");
    } else {
      setSubject(payload.result.subject);
      setBodyText(payload.result.bodyText);
      setWarnings(payload.result.warnings ?? []);
      setFactsUsed(payload.result.factsUsed ?? []);
    }
    setGenerating(false);
  };

  const saveConcept = async () => {
    if (!candidateId || !bodyText.trim()) return;
    setSaving(true);
    setError(null);
    const res = await fetch(`/api/candidates/${candidateId}/communications`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        channel,
        vacancyId: vacancyId || null,
        subject,
        bodyText,
        recipientEmail: channel === "email" ? undefined : null,
      }),
    });
    const payload = await res.json();
    if (!res.ok) {
      setError(payload.error ?? "Opslaan mislukt");
    } else {
      setSavedId(payload.item.id);
      setHistoryRefresh((n) => n + 1);
    }
    setSaving(false);
  };

  const markManualSent = async () => {
    if (!savedId || !candidateId) {
      setError("Sla eerst het concept op.");
      return;
    }
    setMarking(true);
    const res = await fetch(
      `/api/candidates/${candidateId}/communications/${savedId}/mark-manual-sent`,
      { method: "POST" },
    );
    const payload = await res.json();
    if (!res.ok) setError(payload.error ?? "Registreren mislukt");
    else void loadHistory();
    setMarking(false);
  };

  const copyMessage = async () => {
    try {
      await navigator.clipboard.writeText(`${subject}\n\n${bodyText}`);
      setCopyOk(true);
      setTimeout(() => setCopyOk(false), 2000);
    } catch {
      setError("Kopiëren mislukt");
    }
  };

  return (
    <WorkspacePage
      title="AI Outreach Studio"
      description="Genereer recruitment-concepten op basis van kandidaat- en vacaturecontext. Geen automatische verzending."
    >
      <div className="mb-4 flex flex-wrap gap-2 text-sm">
        <Button variant="outline" size="sm" render={<Link href="/outreach">← Bedrijfs-outreach</Link>} />
        {candidateId ? (
          <Button variant="ghost" size="sm" render={<Link href={`/candidates/${candidateId}`}>Kandidaatprofiel</Link>} />
        ) : null}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Context</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <Label>Zoek kandidaat</Label>
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void loadCandidates();
                  }}
                >
                  <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Naam of rol" />
                  <Button type="submit" variant="secondary" disabled={loadingCandidates}>
                    Zoeken
                  </Button>
                </form>
              </div>
              <div className="space-y-2">
                <Label>Kandidaat</Label>
                <select
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  value={candidateId}
                  onChange={(e) => {
                    setCandidateId(e.target.value);
                    setVacancyId("");
                    setSavedId(null);
                  }}
                >
                  <option value="">— Selecteer —</option>
                  {candidates.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.firstName} {c.lastName}
                      {c.candidateCurrentRole ? ` · ${c.candidateCurrentRole}` : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label>Vacature</Label>
                <select
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  value={vacancyId}
                  onChange={(e) => setVacancyId(e.target.value)}
                  disabled={!candidateId}
                >
                  <option value="">— Selecteer —</option>
                  {vacancies.map((v) => (
                    <option key={v.vacancyId} value={v.vacancyId}>
                      {v.vacancyTitle}
                      {v.vacancyLocation ? ` (${v.vacancyLocation})` : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label>Kanaal</Label>
                <select
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as CandidateCommunicationChannel)}
                >
                  <option value="linkedin_manual">{CHANNEL_LABELS.linkedin_manual}</option>
                  <option value="email">{CHANNEL_LABELS.email}</option>
                </select>
              </div>
              <div className="space-y-2">
                <Label>Taal</Label>
                <select
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  value={locale}
                  onChange={(e) => setLocale(e.target.value as OutreachStudioLocale)}
                >
                  {Object.entries(OUTREACH_STUDIO_LOCALE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Toon</Label>
                <select
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  value={tone}
                  onChange={(e) => setTone(e.target.value as OutreachStudioTone)}
                >
                  {Object.entries(OUTREACH_STUDIO_TONE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle className="text-base">Bericht</CardTitle>
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" disabled={generating} onClick={() => void generate()}>
                  {generating ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
                  Genereren
                </Button>
                <Button type="button" size="sm" variant="outline" disabled={generating} onClick={() => void generate()}>
                  <RefreshCw className="size-4" /> Opnieuw
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {!subject && !bodyText ? (
                <p className="text-sm text-muted-foreground flex items-center gap-2">
                  <UserRound className="size-4" />
                  Selecteer context en genereer een concept. Nog geen bericht.
                </p>
              ) : null}
              <Badge variant="secondary">Concept — niet verzonden</Badge>
              {selectedCandidate ? (
                <p className="text-xs text-muted-foreground">
                  Kandidaat: {selectedCandidate.firstName} {selectedCandidate.lastName}
                </p>
              ) : null}
              <FormInput label="Onderwerp" value={subject} onChange={setSubject} />
              <div className="space-y-2">
                <Label>Tekst</Label>
                <Textarea value={bodyText} onChange={(e) => setBodyText(e.target.value)} rows={12} />
              </div>
              {warnings.length > 0 ? (
                <ul className="text-xs text-muted-foreground list-disc pl-4 space-y-1">
                  {warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              ) : null}
              {factsUsed.length > 0 ? (
                <p className="text-[11px] text-muted-foreground">Feitenbron: {factsUsed.join(" · ")}</p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => void copyMessage()}>
                  <Copy className="size-4" /> {copyOk ? "Gekopieerd" : "Kopiëren"}
                </Button>
                <Button type="button" size="sm" onClick={() => void saveConcept()} disabled={saving || !bodyText.trim()}>
                  {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                  Opslaan als concept
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => void markManualSent()}
                  disabled={marking || !savedId}
                >
                  {marking ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                  Handmatig verzonden registreren
                </Button>
              </div>
              {error ? (
                <p className="text-sm text-destructive flex items-center gap-2">
                  <AlertCircle className="size-4 shrink-0" />
                  {error}
                </p>
              ) : null}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Communicatiehistorie</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 max-h-[640px] overflow-y-auto">
            {!candidateId ? (
              <p className="text-sm text-muted-foreground">Selecteer een kandidaat.</p>
            ) : history.length === 0 ? (
              <p className="text-sm text-muted-foreground">Geen eerdere communicatie.</p>
            ) : (
              history.map((item) => (
                <div key={item.id} className="rounded-md border p-2 text-xs space-y-1">
                  <div className="flex flex-wrap gap-1">
                    <Badge variant="outline">{CHANNEL_LABELS[item.channel]}</Badge>
                    <Badge variant="secondary">{DELIVERY_STATUS_LABELS[item.deliveryStatus]}</Badge>
                  </div>
                  <p className="font-medium">{item.subject || "(geen onderwerp)"}</p>
                  <p className="text-muted-foreground line-clamp-3 whitespace-pre-wrap">{item.bodyText}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </WorkspacePage>
  );
}

function FormInput(props: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-2">
      <Label>{props.label}</Label>
      <Input value={props.value} onChange={(e) => props.onChange(e.target.value)} />
    </div>
  );
}
