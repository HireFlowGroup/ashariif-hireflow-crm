import { describe, expect, it } from "vitest";

import {
  isCorporateWithoutRecruitmentRole,
  sanitizeRoleFromSerp,
} from "@/features/candidate-discovery/services/serp-profile-sanitize";

describe("serp-profile-sanitize", () => {
  it("strips digit prefix when title supports glued token", () => {
    expect(sanitizeRoleFromSerp("9Corporate Recruiter", "9Corporate Recruiter bij ACME | LinkedIn")).toBe(
      "Corporate Recruiter",
    );
  });

  it("flags corporate-only titles", () => {
    expect(isCorporateWithoutRecruitmentRole("Corporate Analyst", "Corporate Analyst bij bank")).toBe(true);
    expect(isCorporateWithoutRecruitmentRole("Corporate Recruiter", "Corporate Recruiter recruitment")).toBe(false);
  });
});