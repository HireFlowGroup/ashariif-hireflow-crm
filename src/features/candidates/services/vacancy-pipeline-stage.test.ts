import { describe, expect, it } from "vitest";

import {
  normalizeVacancyPipelineStage,
  vacancyPipelineStageForInsert,
  vacancyPipelineStageLabel,
} from "@/features/candidates/domain/vacancy-pipeline-stage";

describe("vacancy pipeline stages", () => {
  it("mapt legacy applied naar gevonden", () => {
    expect(normalizeVacancyPipelineStage("applied")).toBe("discovered");
    expect(vacancyPipelineStageLabel("applied")).toBe("Gevonden");
  });

  it("gebruikt insert-fallback voor shortlisted", () => {
    expect(vacancyPipelineStageForInsert("shortlisted")).toBe("screening");
    expect(vacancyPipelineStageForInsert("discovered")).toBe("applied");
  });
});