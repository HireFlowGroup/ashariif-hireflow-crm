import { describe, expect, it } from "vitest";

import {
  canHydrateCommunicationFromUrl,
  findOpenConceptForContext,
  isCommunicationReadOnly,
  isStaleCandidateRequest,
  isStudioEditorDirty,
  makeCommunicationHydrationKey,
} from "@/features/outreach-studio/services/outreach-studio-draft.utils";

describe("outreach-studio-draft.utils", () => {
  it("detects dirty editor against snapshot", () => {
    expect(isStudioEditorDirty({ subject: "A", bodyText: "B" }, { subject: "A", bodyText: "C" })).toBe(
      true,
    );
    expect(isStudioEditorDirty({ subject: "A", bodyText: "B" }, { subject: "A", bodyText: "B" })).toBe(
      false,
    );
  });

  it("treats sent communications as read-only", () => {
    expect(isCommunicationReadOnly("manual_sent")).toBe(true);
    expect(isCommunicationReadOnly("concept")).toBe(false);
  });

  it("allows hydration only when URL candidate matches state", () => {
    expect(
      canHydrateCommunicationFromUrl({
        stateCandidateId: "cand-a",
        urlCandidateId: "cand-a",
        urlCommunicationId: "comm-1",
      }),
    ).toBe(true);
    expect(
      canHydrateCommunicationFromUrl({
        stateCandidateId: "cand-b",
        urlCandidateId: "cand-a",
        urlCommunicationId: "comm-1",
      }),
    ).toBe(false);
    expect(
      canHydrateCommunicationFromUrl({
        stateCandidateId: "cand-a",
        urlCandidateId: "cand-a",
        urlCommunicationId: "",
      }),
    ).toBe(false);
  });

  it("detects stale in-flight candidate requests after fast switching", () => {
    expect(isStaleCandidateRequest(1, 2, "cand-a", "cand-a")).toBe(true);
    expect(isStaleCandidateRequest(2, 2, "cand-a", "cand-b")).toBe(true);
    expect(isStaleCandidateRequest(2, 2, "cand-b", "cand-b")).toBe(false);
  });

  it("builds stable hydration keys per candidate and communication", () => {
    expect(makeCommunicationHydrationKey("cand-a", "comm-1")).toBe("cand-a::comm-1");
  });

  it("simulates delayed API: stale generation ignores late response", async () => {
    let currentGeneration = 1;
    const candidateAtStart = "alex";
    const candidateNow = "sam";
    currentGeneration = 2;

    const requestGeneration = 1;
    const stale = isStaleCandidateRequest(
      requestGeneration,
      currentGeneration,
      candidateAtStart,
      candidateNow,
    );
    expect(stale).toBe(true);
  });

  it("finds conflicting open concept for vacancy and channel", () => {
    const items = [
      {
        id: "a",
        deliveryStatus: "concept" as const,
        channel: "linkedin_manual" as const,
        vacancyId: "vac-1",
      },
      {
        id: "b",
        deliveryStatus: "manual_sent" as const,
        channel: "linkedin_manual" as const,
        vacancyId: "vac-1",
      },
    ];
    expect(
      findOpenConceptForContext(items, {
        vacancyId: "vac-1",
        channel: "linkedin_manual",
      })?.id,
    ).toBe("a");
    expect(
      findOpenConceptForContext(items, {
        vacancyId: "vac-1",
        channel: "linkedin_manual",
        excludeId: "a",
      }),
    ).toBeUndefined();
  });
});