import { describe, expect, it } from "vitest";

import { toCompanyId } from "@/features/companies/domain";
import type { Vacancy } from "@/features/vacancies/domain";
import { toVacancyId } from "@/features/vacancies/domain";
import { computeCandidateMatch } from "@/features/candidate-matching/services/candidate-matcher.service";
import { classifyCandidateMatchTier } from "@/features/candidate-discovery/services/candidate-match-tier.service";
import {
  computeEvidenceConfidence,
  computeProfileCompleteness,
} from "@/features/candidate-discovery/services/match-evidence-confidence.service";
import { assessProfileEvidence } from "@/features/candidate-discovery/services/profile-evidence.service";
import { dedupeOverlappingTerms, literalSkillsFromVacancyTerms } from "@/features/candidate-discovery/services/serp-skill-normalization.service";
import type {
  CandidateDiscoveryUnknownField,
  ParsedSerpProfile,
} from "@/features/candidate-discovery/domain/candidate-discovery.types";

const vacancy: Vacancy = {
  id: toVacancyId("v"),
  organizationId: "org",
  companyId: toCompanyId("c"),
  ownerId: null,
  title: "Corporate Recruiter",
  location: "Rotterdam",
  employmentType: "full_time",
  salaryMin: null,
  salaryMax: null,
  status: "open",
  requirements: "Talent acquisition, recruitment",
  createdAt: "x",
  updatedAt: "x",
  description: null,
};

const thinRecruiterProfile: ParsedSerpProfile = {
  linkedinUrl: "https://www.linkedin.com/in/recruiter-sample",
  firstName: "Onbekend",
  lastName: "Onbekend",
  candidateCurrentRole: "Corporate Recruiter",
  currentEmployer: null,
  location: "Rotterdam",
  relevantExperience: "1 jaar ervaring met werving.",
  summary: "Recruitment en talent acquisition in Rotterdam.",
  skills: [],
  experienceYears: 1,
  unknownFields: ["salary", "availability", "skills", "firstName", "lastName"],
  serpTitle: "Corporate Recruiter Rotterdam | LinkedIn",
  serpSnippet: "Recruitment en talent acquisition in Rotterdam. 1 jaar ervaring.",
  serpUrl: "https://www.linkedin.com/in/recruiter-sample",
};

describe("match scoring reliability", () => {
  it("dedupes talent acquisition vs losse tokens", () => {
    const skills = literalSkillsFromVacancyTerms(
      "talent acquisition and recruitment in Rotterdam",
      ["talent", "acquisition", "talent acquisition", "recruitment", "rotterdam"],
    );
    expect(skills).toContain("talent acquisition");
    expect(skills.filter((s) => s === "talent" || s === "acquisition")).toHaveLength(0);
    expect(dedupeOverlappingTerms(["talent acquisition", "talent", "acquisition"])).toEqual([
      "talent acquisition",
    ]);
  });

  it("geeft ervaringsscore bij 1 jaar zonder vacature-eis", () => {
    const match = computeCandidateMatch(
      vacancy,
      {
        firstName: "A",
        lastName: "B",
        candidateCurrentRole: "Corporate Recruiter",
        summary: thinRecruiterProfile.serpSnippet,
        skills: ["talent acquisition"],
        experienceYears: 1,
        location: "Rotterdam",
      },
      { treatUnknownAsZero: true },
    );
    expect(match.breakdown.experienceFit).toBeGreaterThan(0);
  });

  it("thin recruiter profiel krijgt geen sterke match bij ~57 punten", () => {
    const evidence = assessProfileEvidence(vacancy, {
      ...thinRecruiterProfile,
      skills: ["talent acquisition"],
      unknownFields: ["salary", "availability", "firstName", "lastName"],
    });
    const rankUnknownFields: CandidateDiscoveryUnknownField[] = [
      "salary",
      "availability",
      "firstName",
      "lastName",
    ];
    const profileForRank: ParsedSerpProfile = {
      ...thinRecruiterProfile,
      skills: ["talent acquisition"],
      unknownFields: rankUnknownFields,
    };
    const completeness = computeProfileCompleteness(profileForRank);
    const match = computeCandidateMatch(
      vacancy,
      {
        firstName: profileForRank.firstName,
        lastName: profileForRank.lastName,
        candidateCurrentRole: profileForRank.candidateCurrentRole,
        summary: profileForRank.summary,
        skills: profileForRank.skills,
        experienceYears: profileForRank.experienceYears,
        location: profileForRank.location,
      },
      { treatUnknownAsZero: true, evidenceBasedConfidence: true, profileCompleteness: completeness },
    );
    const confidence = computeEvidenceConfidence(profileForRank, evidence);

    expect(confidence).toBeLessThanOrEqual(0.82);
    expect(confidence).toBeGreaterThan(0.35);

    const tier = classifyCandidateMatchTier(match, evidence, 63, 28, {
      candidateCurrentRole: thinRecruiterProfile.candidateCurrentRole,
      serpBlob: `${thinRecruiterProfile.serpTitle} ${thinRecruiterProfile.serpSnippet}`,
      vacancyTitle: vacancy.title,
      evidenceConfidence: confidence,
      profileCompleteness: completeness,
    });
    expect(tier).not.toBe("strong_match");
  });

  it("onderscheidt onbekende info vs bewezen mismatch", () => {
    const insufficient = assessProfileEvidence(vacancy, {
      ...thinRecruiterProfile,
      serpTitle: "LinkedIn-profiel",
      serpSnippet: "",
      skills: [],
      experienceYears: null,
      candidateCurrentRole: null,
      location: null,
      summary: null,
      unknownFields: ["summary", "skills", "experienceYears", "candidateCurrentRole", "location"],
    });
    expect(insufficient.informationStatus).toBe("insufficient_evidence");

    const mismatch = assessProfileEvidence(vacancy, {
      ...thinRecruiterProfile,
      serpTitle: "Corporate Finance Manager | LinkedIn",
      candidateCurrentRole: "Corporate Finance Manager",
      serpSnippet: "Corporate finance Rotterdam",
      skills: ["corporate"],
    });
    expect(mismatch.informationStatus).toBe("proven_mismatch");
  });
});