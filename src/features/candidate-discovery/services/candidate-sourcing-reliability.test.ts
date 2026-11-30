import { describe, expect, it } from "vitest";

import { toCompanyId } from "@/features/companies/domain";
import type { Vacancy } from "@/features/vacancies/domain";
import { toVacancyId } from "@/features/vacancies/domain";
import type { ParsedSerpProfile } from "@/features/candidate-discovery/domain/candidate-discovery.types";
import { buildCandidateDiscoveryQueryPlan } from "@/features/candidate-discovery/services/candidate-discovery-query-builder.service";
import { rankCandidateDiscoveryResults } from "@/features/candidate-discovery/services/candidate-discovery-rank.service";
import { assessProfileEvidence } from "@/features/candidate-discovery/services/profile-evidence.service";
import { computeCandidateMatch } from "@/features/candidate-matching/services/candidate-matcher.service";

function vacancy(title: string, location: string): Vacancy {
  return {
    id: toVacancyId("v"),
    organizationId: "org",
    companyId: toCompanyId("c"),
    ownerId: null,
    title,
    description: null,
    location,
    employmentType: "full_time",
    salaryMin: null,
    salaryMax: null,
    status: "open",
    requirements: null,
    createdAt: "x",
    updatedAt: "x",
  };
}

function serpProfile(input: {
  role: string;
  snippet: string;
  location?: string | null;
  skills?: string[];
}): ParsedSerpProfile {
  return {
    linkedinUrl: `https://www.linkedin.com/in/${input.role.replace(/\s+/g, "-").slice(0, 40)}`,
    firstName: "Test",
    lastName: "User",
    candidateCurrentRole: input.role,
    currentEmployer: null,
    location: input.location ?? null,
    relevantExperience: null,
    summary: input.snippet,
    skills: input.skills ?? [],
    experienceYears: null,
    unknownFields: ["salary", "availability"],
    serpTitle: `${input.role} | LinkedIn`,
    serpSnippet: input.snippet,
    serpUrl: "https://www.linkedin.com/in/x",
  };
}

const PROFESSIONS = [
  {
    name: "Corporate Recruiter",
    vacancy: vacancy("Corporate Recruiter", "Rotterdam"),
    relevant: serpProfile({
      role: "Corporate Recruiter",
      snippet: "Talent acquisition en werving in Rotterdam.",
      location: "Rotterdam",
      skills: ["recruitment"],
    }),
    irrelevant: serpProfile({
      role: "Corporate Finance Manager",
      snippet: "Corporate finance and strategy in Rotterdam.",
      location: "Rotterdam",
    }),
    sparse: serpProfile({
      role: "professional",
      snippet: "LinkedIn profiel",
    }),
  },
  {
    name: "Software Engineer",
    vacancy: vacancy("Software Engineer", "Utrecht"),
    relevant: serpProfile({
      role: "Software Engineer",
      snippet: "TypeScript en React developer in Utrecht.",
      location: "Utrecht",
      skills: ["typescript"],
    }),
    irrelevant: serpProfile({
      role: "Software Sales Manager",
      snippet: "Commercial software sales Utrecht.",
      location: "Utrecht",
    }),
    sparse: serpProfile({ role: "Office Manager", snippet: "Algemeen profiel." }),
  },
  {
    name: "Verpleegkundige",
    vacancy: vacancy("Verpleegkundige", "Den Haag"),
    relevant: serpProfile({
      role: "Verpleegkundige IC",
      snippet: "Werkzaam op de intensive care in Den Haag.",
      location: "Den Haag",
    }),
    irrelevant: serpProfile({
      role: "Verpleegkundig secretaresse",
      snippet: "Administratie op afdeling Den Haag.",
      location: "Den Haag",
    }),
    sparse: serpProfile({ role: "Onbekend", snippet: "Profiel" }),
  },
  {
    name: "Financieel Controller",
    vacancy: vacancy("Financieel Controller", "Amsterdam"),
    relevant: serpProfile({
      role: "Financieel Controller",
      snippet: "SAP en controlling in Amsterdam.",
      location: "Amsterdam",
    }),
    irrelevant: serpProfile({
      role: "Financial Analyst",
      snippet: "Investment analysis Amsterdam.",
      location: "Amsterdam",
    }),
    sparse: serpProfile({ role: "Office Manager", snippet: "Algemeen profiel." }),
  },
  {
    name: "Docent",
    vacancy: vacancy("Docent", "Rotterdam"),
    relevant: serpProfile({
      role: "Docent wiskunde",
      snippet: "Leraar VO Rotterdam.",
      location: "Rotterdam",
    }),
    irrelevant: serpProfile({
      role: "Docentenassistent",
      snippet: "Ondersteuning klas Rotterdam.",
      location: "Rotterdam",
    }),
    sparse: serpProfile({ role: "Office Manager", snippet: "Algemeen profiel." }),
  },
] as const;

describe("candidate sourcing reliability", () => {
  describe.each(PROFESSIONS)("$name", ({ vacancy: vac, relevant, irrelevant, sparse }) => {
    it("genereert geen brede Corporate-only zoekopdrachten", () => {
      if (vac.title !== "Corporate Recruiter") return;
      const plan = buildCandidateDiscoveryQueryPlan(vac);
      expect(plan.queries.some((q) => /\bCorporate Rotterdam\b/i.test(q) && !/recruiter/i.test(q))).toBe(false);
    });

    it("relevant profiel is eligible", () => {
      const evidence = assessProfileEvidence(vac, relevant);
      expect(evidence.eligibleForRanking).toBe(true);
    });

    it("irrelevant woordtreffers zijn niet eligible of laag match", () => {
      const evidence = assessProfileEvidence(vac, irrelevant);
      const match = computeCandidateMatch(
        vac,
        {
          firstName: "X",
          lastName: "Y",
          candidateCurrentRole: irrelevant.candidateCurrentRole,
          summary: irrelevant.serpSnippet,
          skills: irrelevant.skills,
          location: irrelevant.location,
        },
        { treatUnknownAsZero: true },
      );
      expect(evidence.eligibleForRanking === false || match.matchScore < 40).toBe(true);
    });

    it("sparse profiel blijft niet automatisch afgewezen in tier", () => {
      const evidence = assessProfileEvidence(vac, sparse);
      expect(evidence.hasRoleSignal).toBe(false);
      expect(evidence.rejectionReason).toBeTruthy();
    });
  });

  it("Corporate Recruiter: domain mismatch wordt uit ranking gefilterd", () => {
    const vac = vacancy("Corporate Recruiter", "Rotterdam");
    const plan = buildCandidateDiscoveryQueryPlan(vac);
    const finance = serpProfile({
      role: "Corporate Strategy Lead",
      snippet: "Strategy and corporate development Rotterdam.",
      location: "Rotterdam",
    });
    const outcome = rankCandidateDiscoveryResults({
      vacancy: vac,
      queryPlan: plan,
      searchOutcome: {
        attempts: [],
        items: [
          {
            title: finance.serpTitle,
            url: finance.linkedinUrl,
            description: finance.serpSnippet,
            sourceQuery: plan.queries[0]!,
            sourceProvider: "fixture",
          },
        ],
        providerFailures: 0,
        allQueriesFailed: false,
      },
    });
    expect(outcome.ineligibleCount + outcome.irrelevantCount).toBeGreaterThan(0);
    expect(outcome.proposals.length).toBe(0);
  });
});