import {
  expandTitleTermsForSearch,
  roleSynonymsMatchingText,
} from "@/features/candidate-discovery/services/role-title-synonyms";

/** Losse titelwoorden die nooit als zelfstandige zoekterm gebruikt mogen worden. */
export const GENERIC_TITLE_MODIFIERS = new Set([
  "corporate",
  "senior",
  "junior",
  "medior",
  "lead",
  "head",
  "chief",
  "principal",
  "staff",
  "intern",
  "freelance",
  "global",
  "regional",
  "interim",
  "assistant",
  "associate",
  "general",
  "business",
  "professional",
]);

const STOP = new Set(["de", "het", "een", "voor", "met", "van", "and", "the", "bij", "en", "of"]);

export type VacancyRoleSemantics = {
  normalizedTitle: string;
  /** Woorden met professionele betekenis (geen generieke modifiers). */
  domainAnchors: string[];
  allTokens: string[];
  /** Multi-word synoniemen / zinnen voor zoek & bewijs. */
  searchPhrases: string[];
};

function titleTokens(title: string): string[] {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9à-ÿ+#.\s-]/gi, " ")
    .split(/\s+/)
    .filter((t) => t.length > 2 && !STOP.has(t));
}

export function resolveVacancyRoleSemantics(vacancyTitle: string): VacancyRoleSemantics {
  const normalizedTitle = vacancyTitle.trim();
  const allTokens = titleTokens(normalizedTitle);
  const domainAnchors = allTokens.filter((t) => !GENERIC_TITLE_MODIFIERS.has(t));

  const searchPhrases = new Set<string>();
  searchPhrases.add(normalizedTitle);

  for (const term of expandTitleTermsForSearch(normalizedTitle)) {
    if (term.includes(" ") || !GENERIC_TITLE_MODIFIERS.has(term.toLowerCase())) {
      searchPhrases.add(term);
    }
  }

  if (domainAnchors.length >= 2) {
    searchPhrases.add(domainAnchors.join(" "));
  }

  return {
    normalizedTitle,
    domainAnchors: domainAnchors.length > 0 ? domainAnchors : allTokens,
    allTokens,
    searchPhrases: [...searchPhrases].filter((p) => p.length >= 3).slice(0, 12),
  };
}

export function isAllowedStandaloneSearchTerm(term: string, semantics: VacancyRoleSemantics): boolean {
  const lower = term.toLowerCase().trim();
  if (!lower || lower.length < 3) return false;
  if (GENERIC_TITLE_MODIFIERS.has(lower) && !semantics.domainAnchors.includes(lower)) {
    return false;
  }
  if (lower.includes(" ")) return true;
  return semantics.domainAnchors.includes(lower) || semantics.allTokens.includes(lower);
}

export function hasVacancyRoleEvidenceInText(text: string, semantics: VacancyRoleSemantics): boolean {
  const blob = text.toLowerCase();
  const titleLower = semantics.normalizedTitle.toLowerCase();

  if (titleLower.length >= 4 && blob.includes(titleLower)) return true;

  for (const phrase of semantics.searchPhrases) {
    if (phrase.includes(" ") && phrase.length >= 5 && blob.includes(phrase.toLowerCase())) {
      return true;
    }
  }

  const synonymHits = roleSynonymsMatchingText(text, semantics.normalizedTitle);
  if (synonymHits.length > 0) return true;

  if (semantics.domainAnchors.length === 0) {
    return semantics.allTokens.some((t) => blob.includes(t));
  }

  const anchorHits = semantics.domainAnchors.filter((a) => blob.includes(a));
  if (semantics.domainAnchors.length === 1) {
    return anchorHits.length >= 1;
  }

  const requiredHits = Math.min(semantics.domainAnchors.length, 2);
  return anchorHits.length >= requiredHits;
}

/** Profiel benadrukt generieke modifier zonder domeinankers van de vacature (bv. Corporate Finance vs Corporate Recruiter). */
export function hasRoleDomainMismatch(
  roleOrBlob: string,
  vacancyTitle: string,
): boolean {
  const semantics = resolveVacancyRoleSemantics(vacancyTitle);
  const blob = roleOrBlob.toLowerCase();
  const usesGenericModifier = [...GENERIC_TITLE_MODIFIERS].some(
    (mod) => semantics.allTokens.includes(mod) && blob.includes(mod),
  );
  if (!usesGenericModifier) return false;
  return !hasVacancyRoleEvidenceInText(roleOrBlob, semantics);
}