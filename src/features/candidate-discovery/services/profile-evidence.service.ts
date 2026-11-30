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
 * Functiedomein + secundair bewijs verplicht. Locatie alleen uit snippet (niet uit zoekopdracht).
 */
export function assessProfileEvidence(vacancy: Vacancy, profile: ParsedSerpProfile): ProfileEvidenceAssessment {
  const semantics = resolveVacancyRoleSemantics(vacancy.title);
  const roleBlob = `${profile.serpTitle} ${profile.candidateCurrentRole ?? ""}`;
  const snippetBlob = profile.serpSnippet.trim();
  const fullBlob = `${roleBlob} ${snippetBlob}`;

  const hasRoleSignal = hasVacancyRoleEvidenceInText(fullBlob, semantics);

  const roleForDomainCheck = profile.candidateCurrentRole
    ? `${profile.candidateCurrentRole} ${snippetBlob}`
    : `${profile.serpTitle} ${snippetBlob}`;
  const domainMismatch = hasRoleDomainMismatch(roleForDomainCheck, vacancy.title);

  const secondarySignals: string[] = [];

  if (profile.skills.length > 0) {
    secondarySignals.push(`Vaardigheden in zoeksnippet: ${profile.skills.join(", ")}`);
  }

  if (profile.location && vacancy.location && snippetBlob) {
    const vl = vacancy.location.toLowerCase();
    const pl = profile.location.toLowerCase();
    if (snippetBlob.toLowerCase().includes(vl) && (pl.includes(vl) || vl.includes(pl))) {
      secondarySignals.push(`Locatie in zoeksnippet: ${profile.location}`);
    }
  }

  if (profile.experienceYears != null) {
    secondarySignals.push(`Ervaring in zoeksnippet: ${profile.experienceYears} jaar`);
  }

  const synonymHits = roleSynonymsMatchingText(`${snippetBlob} ${roleBlob}`, vacancy.title);
  secondarySignals.push(...synonymHits.map((h) => h.replace("synoniem rol:", "Gerelateerde functie:")));

  if (
    profile.candidateCurrentRole
    && hasVacancyRoleEvidenceInText(profile.candidateCurrentRole, semantics)
  ) {
    secondarySignals.push(`Functie in resultaattitel: ${profile.candidateCurrentRole.slice(0, 100)}`);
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
        "Bewezen afwijking: profiel past niet bij het functiedomein van de vacature.",
      informationStatus: "proven_mismatch",
    };
  }

  if (!hasRoleSignal) {
    return {
      eligibleForRanking: false,
      hasRoleSignal: false,
      hasSecondarySignal,
      secondarySignals: uniqueSignals,
      rejectionReason: "Onvoldoende functiebewijs in het zoekresultaat.",
      informationStatus: "insufficient_evidence",
    };
  }

  if (!hasSecondarySignal) {
    return {
      eligibleForRanking: false,
      hasRoleSignal: true,
      hasSecondarySignal: false,
      secondarySignals: uniqueSignals,
      rejectionReason:
        "Onvoldoende aanvullend bewijs (vaardigheid, locatie in snippet, functie-synoniem of ervaring).",
      informationStatus: "insufficient_evidence",
    };
  }

  return {
    eligibleForRanking: true,
    hasRoleSignal,
    hasSecondarySignal,
    secondarySignals: uniqueSignals,
    rejectionReason: null,
    informationStatus: "adequate",
  };
}