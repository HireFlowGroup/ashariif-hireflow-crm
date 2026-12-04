import { describe, expect, it } from "vitest";

import { outreachStudioProviderLabel } from "@/features/outreach-studio/domain/provider-labels";

describe("outreachStudioProviderLabel", () => {
  it("labels mock and llm providers", () => {
    expect(outreachStudioProviderLabel("mock")).toContain("Template");
    expect(outreachStudioProviderLabel("llm")).toContain("LLM");
    expect(outreachStudioProviderLabel(null)).toContain("Nog niet");
  });
});