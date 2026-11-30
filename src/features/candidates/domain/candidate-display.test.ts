import { describe, expect, it } from "vitest";

import {
  formatCandidateDisplayName,
  isPlaceholderCandidateName,
  parseNameHintsFromLinkedInUrl,
} from "@/features/candidates/domain/candidate-display";

describe("candidate-display", () => {
  it("detects placeholder names", () => {
    expect(isPlaceholderCandidateName("Onbekend", "Onbekend")).toBe(true);
    expect(isPlaceholderCandidateName("Lisa", "Jansen")).toBe(false);
  });

  it("uses linkedin slug hint without inventing confirmed identity", () => {
    const label = formatCandidateDisplayName({
      firstName: "Onbekend",
      lastName: "Onbekend",
      linkedinUrl: "https://www.linkedin.com/in/nadine-de-waardt",
    });
    expect(label).toContain("Nadine");
    expect(label).toContain("niet bevestigd");
  });

  it("parses slug into name parts", () => {
    expect(parseNameHintsFromLinkedInUrl("https://www.linkedin.com/in/jan-de-vries")).toEqual({
      firstName: "Jan",
      lastName: "De Vries",
    });
  });
});