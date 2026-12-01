import { describe, expect, it } from "vitest";

import { parseMatchMetricsFromRationale } from "@/features/candidates/domain/match-metrics";

describe("parseMatchMetricsFromRationale", () => {
  it("leest confidence en compleetheid uit rationale", () => {
    const metrics = parseMatchMetricsFromRationale([
      "Betrouwbaarheid bewijs: 64% — gebaseerd op wat in het zoekresultaat staat.",
      "Profielcompleetheid: 42% — ontbrekende velden betekenen niet automatisch afwijzing.",
    ]);
    expect(metrics.evidenceConfidence).toBeCloseTo(0.64, 2);
    expect(metrics.profileCompleteness).toBeCloseTo(0.42, 2);
  });
});