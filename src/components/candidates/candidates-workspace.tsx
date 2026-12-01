"use client";

import { useState } from "react";

import { CandidateSourcingClient } from "@/components/candidates/candidate-sourcing-client";
import { SavedCandidatesClient } from "@/components/candidates/saved-candidates-client";
import { Button } from "@/components/ui/button";

type TabId = "sourcing" | "saved";

export function CandidatesWorkspace(props: { initialVacancyId?: string; initialTab?: TabId }) {
  const [tab, setTab] = useState<TabId>(props.initialTab ?? (props.initialVacancyId ? "saved" : "sourcing"));

  return (
    <div className="space-y-4">
      <div className="hf-tab-list" role="tablist" aria-label="Kandidaten werkruimte">
        <Button
          type="button"
          size="sm"
          variant={tab === "sourcing" ? "default" : "ghost"}
          className={tab === "sourcing" ? "hf-tab-trigger-active" : ""}
          onClick={() => setTab("sourcing")}
        >
          AI Candidate Sourcing
        </Button>
        <Button
          type="button"
          size="sm"
          variant={tab === "saved" ? "default" : "ghost"}
          className={tab === "saved" ? "hf-tab-trigger-active" : ""}
          onClick={() => setTab("saved")}
        >
          Opgeslagen kandidaten
        </Button>
      </div>
      {tab === "sourcing" ? (
        <CandidateSourcingClient initialVacancyId={props.initialVacancyId} />
      ) : (
        <SavedCandidatesClient initialVacancyId={props.initialVacancyId} />
      )}
    </div>
  );
}