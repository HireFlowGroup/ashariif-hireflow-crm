"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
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
  type CandidateCommunicationDeliveryStatus,
} from "@/features/candidate-communications/domain/types";
import { outreachStudioProviderLabel } from "@/features/outreach-studio/domain/provider-labels";
import {
  OUTREACH_STUDIO_LOCALE_LABELS,
  OUTREACH_STUDIO_TONE_LABELS,
  type OutreachStudioLocale,
  type OutreachStudioGenerateResult,
  type OutreachStudioTone,
} from "@/features/outreach-studio/domain/types";
import {
  canHydrateCommunicationFromUrl,
  findOpenConceptForContext,
  isCommunicationReadOnly,
  isStaleCandidateRequest,
  isStudioEditorDirty,
  makeCommunicationHydrationKey,
  type StudioEditorSnapshot,
} from "@/features/outreach-studio/services/outreach-studio-draft.utils";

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
  deliveryStatus: CandidateCommunicationDeliveryStatus;
  subject: string;
  bodyText: string;
  vacancyId: string | null;
  sentAt: string | null;
  createdAt: string;
};

type CommunicationApiItem = HistoryItem & {
  candidateId?: string;
};

function confirmDiscardDirty(): boolean {
  return window.confirm(
    "Je hebt niet-opgeslagen wijzigingen. Weet je zeker dat je wilt doorgaan? Niet-opgeslagen tekst gaat verloren.",
  );
}

export function OutreachStudioClient({
  initialCandidateId,
  initialVacancyId,
  initialCommunicationId,
}: {
  initialCandidateId?: string;
  initialVacancyId?: string;
  initialCommunicationId?: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlCandidateId = searchParams.get("candidateId") ?? "";
  const urlCommunicationId = searchParams.get("communicationId") ?? "";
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
  const [generationProvider, setGenerationProvider] = useState<
    OutreachStudioGenerateResult["provider"] | null
  >(null);
  const [activeCommunicationId, setActiveCommunicationId] = useState<string | null>(
    initialCommunicationId ?? null,
  );
  const [activeDeliveryStatus, setActiveDeliveryStatus] =
    useState<CandidateCommunicationDeliveryStatus | null>(null);
  const [loadedFromDb, setLoadedFromDb] = useState(false);
  const [editorSnapshot, setEditorSnapshot] = useState<StudioEditorSnapshot | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [allHistory, setAllHistory] = useState<HistoryItem[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [loadingCommunication, setLoadingCommunication] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [marking, setMarking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copyOk, setCopyOk] = useState(false);
  const [historyRefresh, setHistoryRefresh] = useState(0);

  const generateInFlight = useRef(false);
  const saveInFlight = useRef(false);
  const markInFlight = useRef(false);
  const hydratedCommunicationRef = useRef<string | null>(null);
  const candidateIdRef = useRef(candidateId);
  const vacancyIdRef = useRef(vacancyId);
  const communicationLoadGenerationRef = useRef(0);
  const historyLoadGenerationRef = useRef(0);
  const candidateContextLoadGenerationRef = useRef(0);

  useEffect(() => {
    candidateIdRef.current = candidateId;
    vacancyIdRef.current = vacancyId;
  }, [candidateId, vacancyId]);

  const editorReadOnly = activeDeliveryStatus !== null && isCommunicationReadOnly(activeDeliveryStatus);

  const isDirty = useMemo(
    () => isStudioEditorDirty(editorSnapshot, { subject, bodyText }),
    [editorSnapshot, subject, bodyText],
  );

  const syncStudioUrl = useCallback(
    (next: { candidateId?: string; vacancyId?: string; communicationId?: string | null }) => {
      const params = new URLSearchParams();
      if (next.candidateId) params.set("candidateId", next.candidateId);
      if (next.vacancyId) params.set("vacancyId", next.vacancyId);
      if (next.communicationId) params.set("communicationId", next.communicationId);
      const qs = params.toString();
      router.replace(qs ? `/outreach/studio?${qs}` : "/outreach/studio", { scroll: false });
    },
    [router],
  );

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

  const mapHistoryItem = (item: CommunicationApiItem): HistoryItem => ({
    id: item.id,
    channel: item.channel,
    deliveryStatus: item.deliveryStatus,
    subject: item.subject,
    bodyText: item.bodyText,
    vacancyId: item.vacancyId ?? null,
    sentAt: item.sentAt,
    createdAt: item.createdAt,
  });

  const loadHistory = useCallback(async () => {
    if (!candidateId) return;
    const requestCandidateId = candidateId;
    const requestVacancyId = vacancyId;
    const generation = ++historyLoadGenerationRef.current;
    const [filteredRes, allRes] = await Promise.all([
      fetch(
        `/api/candidates/${requestCandidateId}/communications${requestVacancyId ? `?vacancyId=${requestVacancyId}` : ""}`,
      ),
      fetch(`/api/candidates/${requestCandidateId}/communications`),
    ]);
    if (
      isStaleCandidateRequest(
        generation,
        historyLoadGenerationRef.current,
        requestCandidateId,
        candidateIdRef.current,
      )
    ) {
      return;
    }
    const filteredPayload = await filteredRes.json();
    const allPayload = await allRes.json();
    if (filteredRes.ok) setHistory((filteredPayload.items ?? []).map(mapHistoryItem));
    if (allRes.ok) setAllHistory((allPayload.items ?? []).map(mapHistoryItem));
  }, [candidateId, vacancyId]);

  const loadCandidateContext = useCallback(
    async (id: string, preferredVacancyId?: string) => {
      if (!id) return;
      const requestCandidateId = id;
      const generation = ++candidateContextLoadGenerationRef.current;
      const res = await fetch(`/api/candidates/${requestCandidateId}`);
      const payload = await res.json();
      if (
        isStaleCandidateRequest(
          generation,
          candidateContextLoadGenerationRef.current,
          requestCandidateId,
          candidateIdRef.current,
        )
      ) {
        return;
      }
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
      const vac =
        preferredVacancyId && links.some((l) => l.vacancyId === preferredVacancyId)
          ? preferredVacancyId
          : vacancyIdRef.current && links.some((l) => l.vacancyId === vacancyIdRef.current)
            ? vacancyIdRef.current
            : (links[0]?.vacancyId ?? "");
      if (vac) setVacancyId(vac);
    },
    [],
  );

  const applyCommunicationToEditor = useCallback((item: HistoryItem) => {
    setActiveCommunicationId(item.id);
    setActiveDeliveryStatus(item.deliveryStatus);
    setChannel(item.channel);
    setSubject(item.subject);
    setBodyText(item.bodyText);
    setEditorSnapshot({ subject: item.subject, bodyText: item.bodyText });
    setLoadedFromDb(true);
    setGenerationProvider(null);
    setWarnings([]);
    setFactsUsed([]);
    if (item.vacancyId) setVacancyId(item.vacancyId);
    syncStudioUrl({
      candidateId: candidateId || undefined,
      vacancyId: item.vacancyId ?? (vacancyId || undefined),
      communicationId: item.id,
    });
  }, [candidateId, syncStudioUrl, vacancyId]);

  const clearEditor = useCallback(() => {
    setActiveCommunicationId(null);
    setActiveDeliveryStatus(null);
    setSubject("");
    setBodyText("");
    setEditorSnapshot(null);
    setLoadedFromDb(false);
    setGenerationProvider(null);
    setWarnings([]);
    setFactsUsed([]);
    syncStudioUrl({
      candidateId: candidateId || undefined,
      vacancyId: vacancyId || undefined,
      communicationId: null,
    });
  }, [candidateId, syncStudioUrl, vacancyId]);

  const openCommunicationById = useCallback(
    async (communicationId: string, forCandidateId: string) => {
      if (!forCandidateId) return;
      const generation = ++communicationLoadGenerationRef.current;
      setLoadingCommunication(true);
      if (forCandidateId === candidateIdRef.current) {
        setError(null);
      }
      const res = await fetch(
        `/api/candidates/${forCandidateId}/communications/${communicationId}`,
      );
      const payload = await res.json();
      const stale = isStaleCandidateRequest(
        generation,
        communicationLoadGenerationRef.current,
        forCandidateId,
        candidateIdRef.current,
      );
      if (stale) {
        if (communicationLoadGenerationRef.current === generation) {
          setLoadingCommunication(false);
        }
        return;
      }
      if (!res.ok) {
        setError(payload.error ?? "Concept laden mislukt");
        setLoadingCommunication(false);
        return;
      }
      const item = mapHistoryItem(payload.item as CommunicationApiItem);
      applyCommunicationToEditor(item);
      setLoadingCommunication(false);
    },
    [applyCommunicationToEditor],
  );

  const tryOpenHistoryItem = useCallback(
    (item: HistoryItem) => {
      if (item.id === activeCommunicationId) return;
      if (isDirty && !confirmDiscardDirty()) return;
      applyCommunicationToEditor(item);
    },
    [activeCommunicationId, applyCommunicationToEditor, isDirty],
  );

  useEffect(() => {
    void loadCandidates();
  }, [loadCandidates]);

  useEffect(() => {
    if (candidateId) {
      void loadCandidateContext(candidateId, initialVacancyId);
      void loadHistory();
    }
  }, [candidateId, initialVacancyId, loadCandidateContext, loadHistory, historyRefresh]);

  useEffect(() => {
    if (initialCandidateId) setCandidateId(initialCandidateId);
  }, [initialCandidateId]);

  useEffect(() => {
    if (
      !canHydrateCommunicationFromUrl({
        stateCandidateId: candidateId,
        urlCandidateId: urlCandidateId || initialCandidateId || null,
        urlCommunicationId: urlCommunicationId || initialCommunicationId || null,
      })
    ) {
      return;
    }
    const commId = (urlCommunicationId || initialCommunicationId)!;
    const hydrationKey = makeCommunicationHydrationKey(candidateId, commId);
    if (hydratedCommunicationRef.current === hydrationKey) return;
    hydratedCommunicationRef.current = hydrationKey;
    void openCommunicationById(commId, candidateId);
  }, [
    candidateId,
    urlCandidateId,
    urlCommunicationId,
    initialCandidateId,
    initialCommunicationId,
    openCommunicationById,
  ]);

  useEffect(() => {
    if (
      urlCommunicationId &&
      urlCandidateId &&
      urlCandidateId !== candidateId
    ) {
      return;
    }
    if (!urlCommunicationId && hydratedCommunicationRef.current) {
      hydratedCommunicationRef.current = null;
    }
  }, [candidateId, urlCandidateId, urlCommunicationId]);

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!isDirty) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isDirty]);

  const selectedCandidate = useMemo(
    () => candidates.find((c) => c.id === candidateId),
    [candidates, candidateId],
  );

  const runGenerate = async () => {
    if (!candidateId || !vacancyId) {
      setError("Selecteer een kandidaat en vacature.");
      return;
    }
    if (generateInFlight.current) return;

    const conflictingOpen =
      vacancyId &&
      findOpenConceptForContext(allHistory, {
        vacancyId,
        channel,
        excludeId: activeCommunicationId,
      });

    if (conflictingOpen) {
      const proceed = window.confirm(
        "Er is al een open concept voor deze vacature en dit kanaal. Genereren overschrijft alleen de editor; opslaan als nieuw concept blijft geblokkeerd tot je het bestaande concept opent. Doorgaan?",
      );
      if (!proceed) return;
    }

    if (isDirty && !confirmDiscardDirty()) return;

    if (
      activeCommunicationId &&
      activeDeliveryStatus === "concept" &&
      !window.confirm(
        "Genereren overschrijft de huidige editorinhoud. Het opgeslagen concept in de database blijft ongewijzigd tot je opnieuw opslaat. Doorgaan?",
      )
    ) {
      return;
    }

    generateInFlight.current = true;
    setGenerating(true);
    setError(null);
    try {
      const res = await fetch("/api/outreach-studio/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidateId, vacancyId, channel, locale, tone }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error ?? "Genereren mislukt");
        return;
      }
      setSubject(payload.result.subject);
      setBodyText(payload.result.bodyText);
      setWarnings(payload.result.warnings ?? []);
      setFactsUsed(payload.result.factsUsed ?? []);
      setGenerationProvider(payload.result.provider ?? "mock");
      setLoadedFromDb(false);
      setEditorSnapshot(null);
    } finally {
      setGenerating(false);
      generateInFlight.current = false;
    }
  };

  const saveConcept = async () => {
    if (!candidateId || !bodyText.trim() || editorReadOnly) return;
    if (saveInFlight.current) return;

    saveInFlight.current = true;
    setSaving(true);
    setError(null);
    try {
      if (activeCommunicationId && activeDeliveryStatus === "concept") {
        const res = await fetch(
          `/api/candidates/${candidateId}/communications/${activeCommunicationId}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ subject, bodyText }),
          },
        );
        const payload = await res.json();
        if (!res.ok) {
          setError(payload.error ?? "Opslaan mislukt");
          return;
        }
        const item = mapHistoryItem(payload.item as CommunicationApiItem);
        setEditorSnapshot({ subject: item.subject, bodyText: item.bodyText });
        setSubject(item.subject);
        setBodyText(item.bodyText);
        setHistoryRefresh((n) => n + 1);
        return;
      }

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
        if (res.status === 409) {
          setError(
            `${payload.error ?? "Conflict"} Open het bestaande concept uit de historie om verder te werken.`,
          );
        } else {
          setError(payload.error ?? "Opslaan mislukt");
        }
        return;
      }
      const item = mapHistoryItem(payload.item as CommunicationApiItem);
      applyCommunicationToEditor(item);
      setHistoryRefresh((n) => n + 1);
    } finally {
      setSaving(false);
      saveInFlight.current = false;
    }
  };

  const markManualSent = async () => {
    if (!candidateId || !activeCommunicationId || activeDeliveryStatus !== "concept") {
      setError("Open een opgeslagen concept om handmatige verzending te registreren.");
      return;
    }
    if (isDirty) {
      setError("Sla je wijzigingen eerst op voordat je verzending registreert.");
      return;
    }
    if (markInFlight.current) return;

    markInFlight.current = true;
    setMarking(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/candidates/${candidateId}/communications/${activeCommunicationId}/mark-manual-sent`,
        { method: "POST" },
      );
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error ?? "Registreren mislukt");
        return;
      }
      const item = mapHistoryItem(payload.item as CommunicationApiItem);
      applyCommunicationToEditor(item);
      setHistoryRefresh((n) => n + 1);
    } finally {
      setMarking(false);
      markInFlight.current = false;
    }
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

  const handleCandidateChange = (nextId: string) => {
    if (nextId === candidateId) return;
    if (isDirty && !confirmDiscardDirty()) return;
    communicationLoadGenerationRef.current += 1;
    historyLoadGenerationRef.current += 1;
    candidateContextLoadGenerationRef.current += 1;
    setError(null);
    setLoadingCommunication(false);
    hydratedCommunicationRef.current = null;
    setCandidateId(nextId);
    setVacancyId("");
    setVacancies([]);
    setHistory([]);
    setAllHistory([]);
    setActiveCommunicationId(null);
    setActiveDeliveryStatus(null);
    setSubject("");
    setBodyText("");
    setEditorSnapshot(null);
    setLoadedFromDb(false);
    setGenerationProvider(null);
    setWarnings([]);
    setFactsUsed([]);
    syncStudioUrl({ candidateId: nextId || undefined, vacancyId: undefined, communicationId: null });
  };

  const handleVacancyChange = (nextVacancyId: string) => {
    if (nextVacancyId === vacancyId) return;
    if (isDirty && !confirmDiscardDirty()) return;
    setVacancyId(nextVacancyId);
    if (activeCommunicationId) clearEditor();
    setHistoryRefresh((n) => n + 1);
  };

  const statusBadgeLabel =
    activeDeliveryStatus != null
      ? DELIVERY_STATUS_LABELS[activeDeliveryStatus]
      : "Nog niet opgeslagen";

  return (
    <WorkspacePage
      title="AI Outreach Studio"
      description="Genereer recruitment-concepten op basis van kandidaat- en vacaturecontext. Geen automatische verzending."
    >
      <div className="mb-4 flex flex-wrap gap-2 text-sm">
        <Button variant="outline" size="sm" render={<Link href="/outreach">← Bedrijfs-outreach</Link>} />
        {candidateId ? (
          <Button
            variant="ghost"
            size="sm"
            render={<Link href={`/candidates/${candidateId}`}>Kandidaatprofiel</Link>}
          />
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
                  onChange={(e) => handleCandidateChange(e.target.value)}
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
                  onChange={(e) => handleVacancyChange(e.target.value)}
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
                  onChange={(e) => {
                    if (isDirty && !confirmDiscardDirty()) return;
                    setChannel(e.target.value as CandidateCommunicationChannel);
                  }}
                  disabled={editorReadOnly}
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
                {loadedFromDb ? (
                  <p className="text-[11px] text-muted-foreground">
                    Taal is niet opgeslagen bij dit concept — keuze geldt alleen voor nieuwe generaties.
                  </p>
                ) : null}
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
                {loadedFromDb ? (
                  <p className="text-[11px] text-muted-foreground">
                    Toon is niet opgeslagen bij dit concept — keuze geldt alleen voor nieuwe generaties.
                  </p>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle className="text-base">Bericht</CardTitle>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={generating || editorReadOnly}
                  onClick={() => void runGenerate()}
                >
                  {generating ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
                  Genereren
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={generating || editorReadOnly}
                  onClick={() => void runGenerate()}
                >
                  <RefreshCw className="size-4" /> Opnieuw
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {loadingCommunication ? (
                <p className="text-sm text-muted-foreground flex items-center gap-2">
                  <Loader2 className="size-4 animate-spin" />
                  Concept laden…
                </p>
              ) : null}
              {!subject && !bodyText && !loadingCommunication ? (
                <p className="text-sm text-muted-foreground flex items-center gap-2">
                  <UserRound className="size-4" />
                  Selecteer context, open een concept uit de historie, of genereer een nieuw bericht.
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Badge variant={editorReadOnly ? "outline" : "secondary"}>{statusBadgeLabel}</Badge>
                <Badge variant="outline">
                  {outreachStudioProviderLabel(generationProvider, {
                    savedConceptWithoutProvider:
                      loadedFromDb && Boolean(activeCommunicationId) && generationProvider === null,
                  })}
                </Badge>
                {activeCommunicationId ? (
                  <Badge variant="outline" className="font-mono text-[10px]">
                    ID {activeCommunicationId.slice(0, 8)}…
                  </Badge>
                ) : null}
                {isDirty ? <Badge variant="destructive">Niet opgeslagen</Badge> : null}
              </div>
              {selectedCandidate ? (
                <p className="text-xs text-muted-foreground">
                  Kandidaat: {selectedCandidate.firstName} {selectedCandidate.lastName}
                </p>
              ) : null}
              <FormInput
                label="Onderwerp"
                value={subject}
                onChange={setSubject}
                readOnly={editorReadOnly}
              />
              <div className="space-y-2">
                <Label>Tekst</Label>
                <Textarea
                  value={bodyText}
                  onChange={(e) => setBodyText(e.target.value)}
                  rows={12}
                  readOnly={editorReadOnly}
                />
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
                {!editorReadOnly ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => void saveConcept()}
                    disabled={saving || !bodyText.trim()}
                  >
                    {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                    {activeCommunicationId ? "Wijzigingen opslaan" : "Opslaan als concept"}
                  </Button>
                ) : null}
                {!editorReadOnly ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => void markManualSent()}
                    disabled={marking || !activeCommunicationId || isDirty}
                  >
                    {marking ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                    Handmatig verzonden registreren
                  </Button>
                ) : null}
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
              history.map((item) => {
                const isActive = item.id === activeCommunicationId;
                const isReadOnly = isCommunicationReadOnly(item.deliveryStatus);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => tryOpenHistoryItem(item)}
                    className={`w-full rounded-md border p-2 text-left text-xs space-y-1 transition-colors hover:bg-muted/50 ${
                      isActive ? "border-primary ring-1 ring-primary" : ""
                    }`}
                  >
                    <div className="flex flex-wrap gap-1">
                      <Badge variant="outline">{CHANNEL_LABELS[item.channel]}</Badge>
                      <Badge variant="secondary">{DELIVERY_STATUS_LABELS[item.deliveryStatus]}</Badge>
                    </div>
                    <p className="font-medium">{item.subject || "(geen onderwerp)"}</p>
                    <p className="text-muted-foreground line-clamp-3 whitespace-pre-wrap">{item.bodyText}</p>
                    <p className="text-[10px] text-muted-foreground">
                      {isReadOnly ? "Alleen-lezen — klik om te bekijken" : "Klik om te bewerken"}
                    </p>
                  </button>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    </WorkspacePage>
  );
}

function FormInput(props: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  readOnly?: boolean;
}) {
  return (
    <div className="space-y-2">
      <Label>{props.label}</Label>
      <Input
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        readOnly={props.readOnly}
        className={props.readOnly ? "bg-muted" : undefined}
      />
    </div>
  );
}