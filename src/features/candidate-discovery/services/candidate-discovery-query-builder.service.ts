import { getCandidateDiscoveryConfig } from "@/features/candidate-discovery/config/candidate-discovery.config";
import type { CandidateDiscoveryQueryPlan } from "@/features/candidate-discovery/domain/candidate-discovery.types";
import { CandidateDiscoveryError } from "@/features/candidate-discovery/domain/candidate-discovery.errors";
import type { Vacancy } from "@/features/vacancies/domain";
import {
  GENERIC_TITLE_MODIFIERS,
  isAllowedStandaloneSearchTerm,
  resolveVacancyRoleSemantics,
} from "@/features/candidate-discovery/services/vacancy-role-semantics.service";
import {
  dedupeOverlappingTerms,
  extractSkillPhrasesFromText,
} from "@/features/candidate-discovery/services/serp-skill-normalization.service";

const SKILL_STOP = new Set([
  "jaar",
  "years",
  "ervaring",
  "experience",
  "minimaal",
  "minimum",
  "must",
  "have",
  "with",
  "and",
  "the",
]);

function extractSkillTerms(vacancy: Vacancy): string[] {
  const semantics = resolveVacancyRoleSemantics(vacancy.title);
  const blob = [vacancy.requirements, vacancy.description].filter(Boolean).join(" ");
  const tokens = blob
    .toLowerCase()
    .replace(/[^a-z0-9à-ÿ+#.\s-]/gi, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(
      (t) =>
        t.length >= 3
        && !SKILL_STOP.has(t)
        && !GENERIC_TITLE_MODIFIERS.has(t)
        && !semantics.allTokens.includes(t),
    );

  const phrases: string[] = [];
  const techPattern =
    /\b(?:typescript|javascript|python|java|react|node\.?js|kubernetes|docker|aws|azure|sap|sql|postgres|mongodb|scrum|agile)\b/gi;
  for (const match of blob.matchAll(techPattern)) {
    if (match[0]) phrases.push(match[0]);
  }

  const unique = dedupeOverlappingTerms([
    ...extractSkillPhrasesFromText(blob),
    ...phrases,
    ...tokens.slice(0, 12),
  ]).filter((t) => !GENERIC_TITLE_MODIFIERS.has(t.toLowerCase()));

  return unique.slice(0, 6);
}

function quoteIfNeeded(term: string): string {
  return /\s/.test(term) ? `"${term}"` : term;
}

export function buildCandidateDiscoveryQueryPlan(vacancy: Vacancy): CandidateDiscoveryQueryPlan {
  const title = vacancy.title?.trim();
  if (!title || title.length < 2) {
    throw new CandidateDiscoveryError("invalid_vacancy", "Vacaturetitel ontbreekt.");
  }

  const config = getCandidateDiscoveryConfig();
  const location = vacancy.location?.trim() || null;
  const skillTerms = extractSkillTerms(vacancy);
  const semantics = resolveVacancyRoleSemantics(title);
  const site = config.linkedInProfileSiteConstraint;
  const locTerm = location ? quoteIfNeeded(location) : "Nederland";

  const queries: string[] = [];

  queries.push(`${site} ${quoteIfNeeded(title)} ${locTerm}`);

  const altPhrases = semantics.searchPhrases.filter(
    (p) => p.toLowerCase() !== title.toLowerCase() && (p.includes(" ") || p.length >= 5),
  );

  for (const phrase of altPhrases.slice(0, 2)) {
    queries.push(`${site} ${quoteIfNeeded(phrase)} ${locTerm}`);
  }

  if (skillTerms.length > 0) {
    const skill = quoteIfNeeded(skillTerms[0]!);
    queries.push(`${site} ${skill} ${quoteIfNeeded(title)} ${locTerm}`);
  }

  for (const anchor of semantics.domainAnchors) {
    if (!isAllowedStandaloneSearchTerm(anchor, semantics)) continue;
    if (queries.length >= config.maxQueries) break;
    const q = `${site} ${quoteIfNeeded(anchor)} ${locTerm}`;
    if (!queries.includes(q)) queries.push(q);
  }

  const uniqueQueries = [...new Set(queries.map((q) => q.replace(/\s+/g, " ").trim()))].slice(
    0,
    config.maxQueries,
  );

  if (uniqueQueries.length === 0) {
    throw new CandidateDiscoveryError("invalid_vacancy", "Geen zoekopdrachten gegenereerd.");
  }

  return {
    queries: uniqueQueries,
    vacancyTitle: title,
    locationHint: location,
    skillTerms,
  };
}