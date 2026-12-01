import { describe, expect, it } from "vitest";

import {
  mapPipelineRowsToVacancyLinks,
  UNAVAILABLE_VACANCY_TITLE,
} from "@/features/candidates/services/pipeline-vacancy-join";

describe("mapPipelineRowsToVacancyLinks (REL-001)", () => {
  it("behoudt drie koppelingen waarvan één zonder vacature-metadata", () => {
    const vacancyMap = new Map([
      [
        "11111111-1111-4111-8111-111111111111",
        { id: "11111111-1111-4111-8111-111111111111", title: "Corporate Recruiter", location: null },
      ],
      [
        "22222222-2222-4222-8222-222222222222",
        { id: "22222222-2222-4222-8222-222222222222", title: "Test Recruiter Minimal", location: "Remote" },
      ],
    ]);

    const rows = mapPipelineRowsToVacancyLinks(
      [
        {
          vacancy_id: "11111111-1111-4111-8111-111111111111",
          stage: "screening",
          created_at: "2026-01-01T00:00:00Z",
        },
        {
          vacancy_id: "33333333-3333-4333-8333-333333333333",
          stage: "interview",
          created_at: "2026-01-02T00:00:00Z",
        },
        {
          vacancy_id: "22222222-2222-4222-8222-222222222222",
          stage: "discovered",
          created_at: "2026-01-03T00:00:00Z",
        },
      ],
      vacancyMap,
    );

    expect(rows).toHaveLength(3);
    const orphan = rows.find((r) => r.vacancyId === "33333333-3333-4333-8333-333333333333");
    expect(orphan?.vacancyTitle).toBe(UNAVAILABLE_VACANCY_TITLE);
    expect(orphan?.vacancyUnavailable).toBe(true);
    expect(orphan?.pipelineStage).toBe("interview");
    expect(rows.filter((r) => !r.vacancyUnavailable)).toHaveLength(2);
  });
});