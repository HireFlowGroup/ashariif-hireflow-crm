import { getCandidateDiscoveryConfig } from "@/features/candidate-discovery/config/candidate-discovery.config";
import type { CandidateDiscoveryQueryPlan } from "@/features/candidate-discovery/domain/candidate-discovery.types";
import { CandidateDiscoveryError } from "@/features/candidate-discovery/domain/candidate-discovery.errors";
import type { CandidateSourcingSearchCriteria } from "@/features/candidate-discovery/domain/candidate-sourcing-criteria.types";
import { buildCandidateDiscoveryQueryPlan } from "@/features/candidate-discovery/services/candidate-discovery-query-builder.service";
import { expandRegionalLocations } from "@/features/candidate-discovery/services/regional-location-expansion";
import {
  isAllowedStandaloneSearchTerm,
  resolveVacancyRoleSemantics,
} from "@/features/candidate-discovery/services/vacancy-role-semantics.service";
import type { Vacancy } from "@/features/vacancies/domain";

function quoteIfNeeded(term: string): string {
  return /\s/.test(term) ? `"${term}"` : term;
}

function tokensFromInstructions(text: string | undefined): string[] {
  if (!text?.trim()) return [];
  return text
    .toLowerCase()
    .replace(/[^a-z0-9à-ÿ+#.\s-]/gi, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 4)
    .slice(0, 6);
}

function mergeVacancyWithCriteria(vacancy: Vacancy, criteria: CandidateSourcingSearchCriteria): Vacancy {
  return {
    ...vacancy,
    title: criteria.jobTitle?.trim() || vacancy.title,
    location: criteria.location?.trim() || vacancy.location,
    requirements: [
      vacancy.requirements,
      criteria.skills?.length ? `Skills: ${criteria.skills.join(", ")}` : null,
      criteria.industry ? `Sector: ${criteria.industry}` : null,
      criteria.keywords?.length ? criteria.keywords.join(" ") : null,
      criteria.naturalLanguageInstructions,
      criteria.experienceYearsMin ? `Minimaal ${criteria.experienceYearsMin} jaar ervaring` : null,
    ]
      .filter(Boolean)
      .join("\n"),
  };
}

export function buildCandidateSourcingQueryPlan(input: {
  vacancy: Vacancy;
  criteria: CandidateSourcingSearchCriteria;
}): CandidateDiscoveryQueryPlan {
  const config = getCandidateDiscoveryConfig();
  const site = config.linkedInProfileSiteConstraint;
  const mergedVacancy = mergeVacancyWithCriteria(input.vacancy, input.criteria);
  const basePlan = buildCandidateDiscoveryQueryPlan(mergedVacancy);

  const titles = [
    input.criteria.jobTitle?.trim(),
    ...(input.criteria.additionalJobTitles ?? []),
    mergedVacancy.title,
  ].filter(Boolean) as string[];

  const primaryLocation =
    input.criteria.location?.trim() || mergedVacancy.location?.trim() || "Nederland";
  const locations = expandRegionalLocations(primaryLocation, 6);
  const skillTerms = [
    ...(input.criteria.skills ?? []),
    ...basePlan.skillTerms,
    ...tokensFromInstructions(input.criteria.naturalLanguageInstructions),
    ...(input.criteria.keywords ?? []),
  ].slice(0, 10);

  const extraQueries: string[] = [];

  for (const rawTitle of titles) {
    const semantics = resolveVacancyRoleSemantics(rawTitle);
    for (const loc of locations.slice(0, 3)) {
      extraQueries.push(`${site} ${quoteIfNeeded(semantics.normalizedTitle)} ${quoteIfNeeded(loc)}`);

      for (const phrase of semantics.searchPhrases) {
        if (!phrase.includes(" ") && !isAllowedStandaloneSearchTerm(phrase, semantics)) continue;
        extraQueries.push(`${site} ${quoteIfNeeded(phrase)} ${quoteIfNeeded(loc)}`);
      }

      if (skillTerms[0]) {
        extraQueries.push(
          `${site} ${quoteIfNeeded(skillTerms[0])} ${quoteIfNeeded(semantics.normalizedTitle)} ${quoteIfNeeded(loc)}`,
        );
      }
    }
  }

  if (input.criteria.industry?.trim()) {
    for (const rawTitle of titles.slice(0, 1)) {
      const semantics = resolveVacancyRoleSemantics(rawTitle);
      for (const loc of locations.slice(0, 2)) {
        extraQueries.push(
          `${site} ${quoteIfNeeded(semantics.normalizedTitle)} ${quoteIfNeeded(input.criteria.industry)} ${quoteIfNeeded(loc)}`,
        );
      }
    }
  }

  const queries = [...new Set([...basePlan.queries, ...extraQueries].map((q) => q.replace(/\s+/g, " ").trim()))].slice(
    0,
    config.maxQueries,
  );

  if (queries.length === 0) {
    throw new CandidateDiscoveryError("invalid_vacancy", "Geen zoekopdrachten gegenereerd.");
  }

  return {
    queries,
    vacancyTitle: mergedVacancy.title,
    locationHint: primaryLocation,
    skillTerms: [...new Set(skillTerms)],
  };
}