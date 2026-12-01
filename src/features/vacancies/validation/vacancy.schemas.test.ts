import { describe, expect, it } from "vitest";

import {
  createVacancyInputSchema,
  updateVacancyInputSchema,
} from "@/features/vacancies/validation/vacancy.schemas";

const companyId = "11111111-1111-4111-8111-111111111111";

describe("createVacancyInputSchema", () => {
  it("accepteert minimale invoer (alleen bedrijf en titel, overige null)", () => {
    const result = createVacancyInputSchema.safeParse({
      companyId,
      title: "Corporate Recruiter",
      description: null,
      location: null,
      requirements: null,
      salaryMin: null,
      salaryMax: null,
      employmentType: "full_time",
      status: "draft",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.description).toBeUndefined();
      expect(result.data.salaryMin).toBeUndefined();
      expect(result.data.salaryMax).toBeUndefined();
    }
  });

  it("accepteert gedeeltelijke invoer met lege strings", () => {
    const result = createVacancyInputSchema.safeParse({
      companyId,
      title: "  Recruiter  ",
      location: "  ",
      description: "",
      salaryMin: "",
      salaryMax: "",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.title).toBe("Recruiter");
      expect(result.data.location).toBeUndefined();
      expect(result.data.salaryMin).toBeUndefined();
    }
  });

  it("accepteert volledige invoer met salaris", () => {
    const result = createVacancyInputSchema.safeParse({
      companyId,
      title: "Recruiter",
      description: "Tekst",
      location: "Rotterdam",
      requirements: "HBO",
      salaryMin: 40000,
      salaryMax: 55000,
      employmentType: "full_time",
      status: "open",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.salaryMin).toBe(40000);
      expect(result.data.salaryMax).toBe(55000);
    }
  });

  it("weigert salarisrange waar max < min", () => {
    const result = createVacancyInputSchema.safeParse({
      companyId,
      title: "Recruiter",
      salaryMin: 60000,
      salaryMax: 50000,
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toContain("Maximumsalaris");
    }
  });
});

describe("updateVacancyInputSchema", () => {
  it("accepteert null voor optionele tekstvelden", () => {
    const result = updateVacancyInputSchema.safeParse({
      title: "Nieuwe titel",
      description: null,
      location: null,
    });

    expect(result.success).toBe(true);
  });

  it("accepteert leegmaken locatie met null", () => {
    const result = updateVacancyInputSchema.safeParse({
      location: null,
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.location).toBeNull();
    }
  });
});