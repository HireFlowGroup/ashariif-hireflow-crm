import type {
  ParsedSerpProfile,
  ProfileEvidenceAssessment,
} from "@/features/candidate-discovery/domain/candidate-discovery.types";
import type { Vacancy } from "@/features/vacancies/domain";
import { roleSynonymsMatchingText } from "@/features/candidate-discovery/services/role-title-synonyms";
import {
  hasRoleDomainMismatch,
  hasVacancyRoleEvidenceInText,
  resolveVacancyRoleSemantics,
} from "@/features/candidate-discovery/services/vacancy-role-semantics.service";

/**
 * Geen ranking op alléén functietitel: functiedomein + secundair bewijs verplicht.
 */
export function assessProfileEvidence(vacancy: Vacancy, profile: ParsedSerpProfile): ProfileEvidenceAssessment {
  const semantics = resolveVacancyRoleSemantics(vacancy.title);
  const roleBlob = `${profile.serpTitle} ${profile.candidateCurrentRole ?? ""}`;
  const secondaryBlob = `${profile.serpSnippet} ${profile.candidateCurrentRole ?? ""}`.trim();
  const fullBlob = `${roleBlob} ${profile.serpSnippet}`;

  const hasRoleSignal = hasVacancyRoleEvidenceInText(fullBlob, semantics);

  const domainMismatch = hasRoleDomainMismatch(
    `${profile.candidateCurrentRole ?? ""} ${profile.serpTitle}`,
    vacancy.title,
  );

  const secondarySignals: string[] = [];

  if (profile.skills.length > 0) {
    secondarySignals.push(`vaardigheid in zoekresultaat: ${profile.skills.join(", ")}`);
  }

  if (profile.location && vacancy.location) {
    const vl = vacancy.location.toLowerCase();
    const pl = profile.location.toLowerCase();
    if (pl.includes(vl) || vl.includes(pl)) {
      secondarySignals.push(`locatie in zoekresultaat: ${profile.location}`);
    }
  }

  if (profile.experienceYears != null) {
    secondarySignals.push(`ervaring vermeld in snippet: ${profile.experienceYears} jaar`);
  }

  const synonymHits = [
    ...roleSynonymsMatchingText(secondaryBlob, vacancy.title),
    ...roleSynonymsMatchingText(roleBlob, vacancy.title),
  ];
  secondarySignals.push(...synonymHits);

  if (
    profile.candidateCurrentRole
    && profile.candidateCurrentRole.length >= 4
    && hasVacancyRoleEvidenceInText(profile.candidateCurrentRole, semantics)
  ) {
    secondarySignals.push(`rol bevestigd in SERP-titel: ${profile.candidateCurrentRole.slice(0, 100)}`);
  }

  const uniqueSignals = [...new Set(secondarySignals)];
  const hasSecondarySignal = uniqueSignals.length > 0;

  if (domainMismatch) {
    return {
      eligibleForRanking: false,
      hasRoleSignal: false,
      hasSecondarySignal,
      secondarySignals: uniqueSignals,
      rejectionReason:
        "Aantoonbare rolfout: profiel deelt generieke titelwoord maar niet het vacaturefunctiedomein.",
    };
  }

  if (!hasRoleSignal) {
    return {
      eligibleForRanking: false,
      hasRoleSignal: false,
      hasSecondarySignal,
      secondarySignals: uniqueSignals,
      rejectionReason: "Geen functiegerelateerd signaal in zoekresultaat.",
    };
  }

  if (!hasSecondarySignal) {
    return {
      eligibleForRanking: false,
      hasRoleSignal: true,
      hasSecondarySignal: false,
      secondarySignals: uniqueSignals,
      rejectionReason:
        "Onvoldoende secundair bewijs: minimaal vaardigheid, locatie, synoniem rol of ervaring in SERP vereist.",
    };
  }

  return {
    eligibleForRanking: true,
    hasRoleSignal,
    hasSecondarySignal,
    secondarySignals: uniqueSignals,
    rejectionReason: null,
  };
}