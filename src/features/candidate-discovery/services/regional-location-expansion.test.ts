import { describe, expect, it } from "vitest";

import { expandRegionalLocations } from "@/features/candidate-discovery/services/regional-location-expansion";

describe("expandRegionalLocations", () => {
  it("adds regional variants for Rotterdam", () => {
    const locations = expandRegionalLocations("Rotterdam", 5);
    expect(locations[0]).toBe("Rotterdam");
    expect(locations).toContain("Randstad");
    expect(locations).toContain("Zuid-Holland");
  });
});