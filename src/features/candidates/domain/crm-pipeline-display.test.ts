import { describe, expect, it } from "vitest";

import { isRecruitmentStatus, recruitmentStatusLabel } from "@/features/candidates/domain/recruitment-status";
import { vacancyPipelineStageLabel } from "@/features/candidates/domain/vacancy-pipeline-stage";

describe("CRM-status vs vacaturefase (weergave)", () => {
  it("CRM-status new is Nieuw, niet als vacaturefase Gevonden in CRM-label", () => {
    expect(isRecruitmentStatus("new")).toBe(true);
    expect(recruitmentStatusLabel("new")).toBe("Nieuw");
  });

  it("vacaturefase screening blijft Screening", () => {
    expect(vacancyPipelineStageLabel("screening")).toBe("Screening");
  });
});