"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Loader2, Mail, MessageSquare } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  CHANNEL_LABELS,
  DELIVERY_STATUS_LABELS,
  type CandidateCommunicationChannel,
  type CandidateCommunicationDeliveryStatus,
} from "@/features/candidate-communications/domain/types";

type CommunicationItem = {
  id: string;
  channel: CandidateCommunicationChannel;
  deliveryStatus: CandidateCommunicationDeliveryStatus;
  subject: string;
  bodyText: string;
  vacancyId: string | null;
  sentAt: string | null;
  createdAt: string;
};

export function CandidateCommunicationHistory({
  candidateId,
  refreshKey = 0,
}: {
  candidateId: string;
  refreshKey?: number;
}) {
  const [items, setItems] = useState<CommunicationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await fetch(`/api/candidates/${candidateId}/communications`);
    const payload = await res.json();
    if (!res.ok) {
      setError(payload.error ?? "Communicatiehistorie laden mislukt");
      setItems([]);
    } else {
      setItems(payload.items ?? []);
    }
    setLoading(false);
  }, [candidateId]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const markManualSent = async (communicationId: string) => {
    setActionId(communicationId);
    const res = await fetch(
      `/api/candidates/${candidateId}/communications/${communicationId}/mark-manual-sent`,
      { method: "POST" },
    );
    const payload = await res.json();
    if (!res.ok) {
      setError(payload.error ?? "Registreren mislukt");
    } else {
      await load();
    }
    setActionId(null);
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-base">Communicatiehistorie</CardTitle>
        <Button type="button" variant="ghost" size="sm" onClick={() => void load()}>
          Vernieuwen
        </Button>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">
          Concepten zijn niet verzonden. Handmatig verzonden betekent: recruiter heeft zelf verstuurd
          (bijv. LinkedIn kopiëren/plakken). Provider-verzonden wordt alleen gekoppeld na een echt
          verzonden outreach-bericht.
        </p>
        {loading ? (
          <Loader2 className="size-4 animate-spin text-muted-foreground" />
        ) : items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nog geen communicatie vastgelegd.</p>
        ) : (
          items.map((item) => (
            <div key={item.id} className="rounded-md border p-3 text-sm space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                {item.channel === "email" ? (
                  <Mail className="size-3.5 text-muted-foreground" />
                ) : (
                  <MessageSquare className="size-3.5 text-muted-foreground" />
                )}
                <span className="font-medium">{item.subject || "(geen onderwerp)"}</span>
                <Badge variant="outline">{CHANNEL_LABELS[item.channel]}</Badge>
                <Badge
                  variant={
                    item.deliveryStatus === "concept"
                      ? "secondary"
                      : item.deliveryStatus === "manual_sent" || item.deliveryStatus === "provider_sent"
                        ? "default"
                        : "destructive"
                  }
                >
                  {DELIVERY_STATUS_LABELS[item.deliveryStatus]}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground whitespace-pre-wrap line-clamp-4">{item.bodyText}</p>
              <p className="text-[11px] text-muted-foreground">
                Aangemaakt {new Date(item.createdAt).toLocaleString("nl-NL")}
                {item.sentAt ? ` · Verzonden ${new Date(item.sentAt).toLocaleString("nl-NL")}` : null}
              </p>
              {item.deliveryStatus === "concept" ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={actionId === item.id}
                  onClick={() => void markManualSent(item.id)}
                >
                  {actionId === item.id ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="size-4" />
                  )}
                  Markeer als handmatig verzonden
                </Button>
              ) : null}
            </div>
          ))
        )}
        {error ? <p className="text-xs text-destructive">{error}</p> : null}
      </CardContent>
    </Card>
  );
}