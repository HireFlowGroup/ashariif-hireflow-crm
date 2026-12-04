import { describe, expect, it } from "vitest";

import type { OutreachStudioContext } from "@/features/outreach-studio/services/outreach-studio-context.service";
import { generateOutreachStudioMessage } from "@/features/outreach-studio/services/outreach-studio-generator.service";

const baseContext: OutreachStudioContext = {
  candidateName: "Alex Jansen",
  role: null,
  employer: null,
  location: "Utrecht",
  skills: [],
  summary: null,
  linkedinUrl: null,
  email: null,
  vacancyTitle: "DevOps Engineer",
  vacancyLocation: "Utrecht",
  companyName: "Acme BV",
  priorSubjects: [],
  communications: [],
};

describe("generateOutreachStudioMessage", () => {
  it("does not invent role claims when role is missing", () => {
    const result = generateOutreachStudioMessage(baseContext, {
      channel: "linkedin_manual",
      locale: "nl",
      tone: "professional",
    });
    expect(result.bodyText.toLowerCase()).not.toContain("werkzaam");
    expect(result.warnings.some((w) => w.includes("Beperkte"))).toBe(true);
    expect(result.provider).toBe("mock");
  });

  it("generates Arabic and English without inventing employers", () => {
    const ar = generateOutreachStudioMessage(baseContext, {
      channel: "linkedin_manual",
      locale: "ar",
      tone: "direct",
    });
    expect(ar.bodyText).toContain("مرحباً");
    const en = generateOutreachStudioMessage(baseContext, {
      channel: "email",
      locale: "en",
      tone: "professional",
    });
    expect(en.subject).toContain("introduction");
    expect(en.bodyText).toContain("[Your name / HireFlow]");
    expect(en.bodyText).not.toContain("[Uw naam / HireFlow]");
  });

  it("includes only provided role and employer", () => {
    const result = generateOutreachStudioMessage(
      { ...baseContext, role: "Platform Engineer", employer: "TechCo" },
      { channel: "email", locale: "en", tone: "warm" },
    );
    expect(result.bodyText).toContain("Platform Engineer");
    expect(result.bodyText).toContain("TechCo");
    expect(result.factsUsed).toContain("role:Platform Engineer");
  });
});