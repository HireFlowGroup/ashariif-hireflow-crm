import { describe, expect, it } from "vitest";

import { outreachStudioProviderLabel } from "@/features/outreach-studio/domain/provider-labels";

describe("outreachStudioProviderLabel", () => {
  it("labels mock and llm providers", () => {
    expect(outreachStudioProviderLabel("mock")).toContain("Template");
    expect(outreachStudioProviderLabel("llm")).toContain("LLM");
    expect(outreachStudioProviderLabel(null)).toContain("Nog niet");
  });

  it("uses neutral label for saved concepts without stored provider", () => {
    expect(
      outreachStudioProviderLabel(null, { savedConceptWithoutProvider: true }),
    ).toContain("Opgeslagen concept");
    expect(outreachStudioProviderLabel(null, { savedConceptWithoutProvider: true })).not.toContain(
      "Nog niet gegenereerd",
    );
  });
});