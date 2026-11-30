"use client";

import { useState } from "react";

import { CandidateSourcingClient } from "@/components/candidates/candidate-sourcing-client";
import { SavedCandidatesClient } from "@/components/candidates/saved-candidates-client";
import { Button } from "@/components/ui/button";

type TabId = "sourcing" | "saved";

export function CandidatesWorkspace() {
  const [tab, setTab] = useState<TabId>("sourcing");

  return (
    <div className="space-y-4">
      <div className="inline-flex rounded-lg border bg-muted/40 p-1">
        <Button
          type="button"
          size="sm"
          variant={tab === "sourcing" ? "default" : "ghost"}
          onClick={() => setTab("sourcing")}
        >
          AI Candidate Sourcing
        </Button>
        <Button
          type="button"
          size="sm"
          variant={tab === "saved" ? "default" : "ghost"}
          onClick={() => setTab("saved")}
        >
          Opgeslagen kandidaten
        </Button>
      </div>
      {tab === "sourcing" ? <CandidateSourcingClient /> : <SavedCandidatesClient />}
    </div>
  );
}