import { describe, expect, it } from "vitest";

import {
  findOpenConceptForContext,
  isCommunicationReadOnly,
  isStudioEditorDirty,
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