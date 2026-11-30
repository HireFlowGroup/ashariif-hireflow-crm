import type { Vacancy } from "@/features/vacancies/domain";
import type {
  CandidateMatchBreakdown,
  CandidateMatchInput,
  CandidateMatchResult,
} from "@/features/candidate-matching/domain/match.types";
import { candidateMatchResultSchema } from "@/features/candidate-matching/domain/match.types";
import {
  GENERIC_TITLE_MODIFIERS,
  hasVacancyRoleEvidenceInText,
  resolveVacancyRoleSemantics,
} from "@/features/candidate-discovery/services/vacancy-role-semantics.service";
import { dedupeOverlappingTerms } from "@/features/candidate-discovery/services/serp-skill-normalization.service";

const STOP_WORDS = new Set([
  "de",
  "het",
  "een",
  "en",
  "of",
  "voor",
  "met",
  "van",
  "in",
  "op",
  "te",
  "als",
  "bij",
  "naar",
  "the",
  "and",
  "for",
  "with",
  "years",
  "jaar",
  "ervaring",
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9à-ÿ+#.\s-]/gi, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 2 && !STOP_WORDS.has(t));
}

function uniqueTokens(texts: string[]): Set<string> {
  const tokens = new Set<string>();
  for (const text of texts) {
    for (const token of tokenize(text)) {
      tokens.add(token);
    }
  }
  return tokens;
}

export type CandidateMatchOptions = {
  /** SERP-sourcing: geen fictieve partial scores voor onbekende velden. */
  treatUnknownAsZero?: boolean;
  /** Confidence alleen op bewijs (discovery); niet op matchScore. */
  evidenceBasedConfidence?: boolean;
  profileCompleteness?: number;
};

function overlapRatio(
  required: Set<string>,
  provided: Set<string>,
  treatUnknownAsZero: boolean,
): number {
  if (required.size === 0) return treatUnknownAsZero ? 0 : provided.size > 0 ? 0.6 : 0.4;
  let hits = 0;
  for (const token of required) {
    if (provided.has(token)) hits += 1;
  }
  return hits / required.size;
}

function normalizeLocation(value: string | null | undefined): string {
  return (value ?? "").toLowerCase().replace(/\s+/g, " ").trim();
}

function locationsMatch(a: string | null | undefined, b: string | null | undefined): boolean {
  const left = normalizeLocation(a);
  const right = normalizeLocation(b);
  if (!left || !right) return false;
  return left.includes(right) || right.includes(left);
}

function formatSalaryRange(min: number | null | undefined, max: number | null | undefined): string {
  if (min != null && max != null) return `€${min.toLocaleString("nl-NL")} – €${max.toLocaleString("nl-NL")} bruto p/j`;
  if (min != null) return `vanaf €${min.toLocaleString("nl-NL")} bruto p/j`;
  if (max != null) return `tot €${max.toLocaleString("nl-NL")} bruto p/j`;
  return "Niet opgegeven";
}

function scoreRoleFit(
  vacancy: Vacancy,
  candidate: CandidateMatchInput,
  options?: CandidateMatchOptions,
): number {
  const treatUnknownAsZero = options?.treatUnknownAsZero === true;
  const semantics = resolveVacancyRoleSemantics(vacancy.title);
  const candidateBlob = [candidate.candidateCurrentRole ?? "", candidate.summary ?? ""].filter(Boolean).join(" ");

  if (treatUnknownAsZero && !candidateBlob.trim()) return 0;

  if (hasVacancyRoleEvidenceInText(candidateBlob, semantics)) {
    return 22;
  }

  const roleTokens = new Set(
    semantics.domainAnchors.length > 0 ? semantics.domainAnchors : semantics.allTokens,
  );
  const candidateTokens = uniqueTokens([candidateBlob]);
  if (treatUnknownAsZero && candidateTokens.size === 0) return 0;

  const ratio = overlapRatio(roleTokens, candidateTokens, treatUnknownAsZero);
  return Math.round(Math.min(25, ratio * 25));
}

function scoreSkillsFit(
  vacancy: Vacancy,
  candidate: CandidateMatchInput,
  options?: CandidateMatchOptions,
): {
  score: number;
  matched: string[];
  missing: string[];
} {
  const treatUnknownAsZero = options?.treatUnknownAsZero === true;
  if (treatUnknownAsZero && (candidate.skills ?? []).length === 0) {
    return { score: 0, matched: [], missing: [] };
  }

  const requirementText = [vacancy.requirements, vacancy.description, vacancy.title]
    .filter(Boolean)
    .join(" ");
  const requirementTokens = uniqueTokens([requirementText]);
  for (const token of [...requirementTokens]) {
    if (GENERIC_TITLE_MODIFIERS.has(token)) requirementTokens.delete(token);
  }
  const normalizedCandidateSkills = dedupeOverlappingTerms(candidate.skills ?? []);
  const candidateTokens = uniqueTokens([
    ...normalizedCandidateSkills,
    candidate.summary ?? "",
    candidate.candidateCurrentRole ?? "",
  ]);

  const matched: string[] = [];
  for (const skill of normalizedCandidateSkills) {
    const lower = skill.toLowerCase();
    if (
      requirementText.toLowerCase().includes(lower)
      || [...requirementTokens].some((t) => lower.includes(t) || t.includes(lower))
    ) {
      matched.push(skill);
    }
  }
  const dedupedMatched = dedupeOverlappingTerms(matched);

  const missing: string[] = [];
  for (const token of requirementTokens) {
    if (token.length < 4) continue;
    const found =
      candidateTokens.has(token)
      || normalizedCandidateSkills.some((s) => s.toLowerCase().includes(token) || token.includes(s.toLowerCase()));
    if (!found && missing.length < 5) missing.push(token);
  }

  const ratio = overlapRatio(requirementTokens, candidateTokens, treatUnknownAsZero);
  const skillBoost = Math.min(14, dedupedMatched.length * 4);
  const explicitMatchBoost = dedupedMatched.length >= 2 ? 5 : 0;
  return {
    score: Math.round(Math.min(30, ratio * 16 + skillBoost + explicitMatchBoost)),
    matched: dedupedMatched,
    missing,
  };
}

function scoreLocationFit(
  vacancy: Vacancy,
  candidate: CandidateMatchInput,
  options?: CandidateMatchOptions,
): number {
  const treatUnknownAsZero = options?.treatUnknownAsZero === true;
  if (!vacancy.location || !candidate.location) return treatUnknownAsZero ? 0 : 6;
  if (locationsMatch(vacancy.location, candidate.location)) return 15;
  if (/remote|hybride|thuis/i.test(vacancy.location) || /remote|hybride|thuis/i.test(candidate.location ?? "")) {
    return 12;
  }
  return 2;
}

function scoreExperienceFit(
  vacancy: Vacancy,
  candidate: CandidateMatchInput,
  options?: CandidateMatchOptions,
): number {
  const treatUnknownAsZero = options?.treatUnknownAsZero === true;
  const text = [vacancy.requirements, vacancy.description, vacancy.title].join(" ").toLowerCase();
  const yearsRequired = text.match(/(\d+)\+?\s*(?:jaar|years)/)?.[1];
  const required = yearsRequired ? Number(yearsRequired) : null;
  const actual = candidate.experienceYears ?? null;

  if (actual === null) return treatUnknownAsZero ? 0 : 8;
  if (required === null) {
    if (treatUnknownAsZero && actual != null) {
      if (actual >= 5) return 12;
      if (actual >= 2) return 8;
      return 5;
    }
    return treatUnknownAsZero ? 0 : 8;
  }
  if (actual >= required) return 15;
  if (actual >= required - 1) return 11;
  if (actual >= required - 2) return 7;
  return 3;
}

function scoreSalaryFit(
  vacancy: Vacancy,
  candidate: CandidateMatchInput,
  options?: CandidateMatchOptions,
): {
  score: number;
  note: string | null;
} {
  const treatUnknownAsZero = options?.treatUnknownAsZero === true;
  const candMin = candidate.salaryExpectationMin ?? null;
  const candMax = candidate.salaryExpectationMax ?? null;
  const vacMin = vacancy.salaryMin;
  const vacMax = vacancy.salaryMax;

  if (candMin === null && candMax === null) {
    return treatUnknownAsZero
      ? { score: 0, note: "Salaris niet bekend in bron — niet meegewogen." }
      : { score: 7, note: "Salarisrange onvolledig — handmatig verifiëren." };
  }

  if (vacMin === null && vacMax === null) {
    return treatUnknownAsZero
      ? { score: 0, note: "Vacaturebudget onbekend — salaris niet meegewogen." }
      : { score: 7, note: "Salarisrange onvolledig — handmatig verifiëren." };
  }

  const expectation = candMin ?? candMax!;
  const budgetMax = vacMax ?? vacMin!;
  const budgetMin = vacMin ?? vacMax!;

  if (expectation <= budgetMax && (candMax ?? expectation) >= budgetMin) {
    return { score: 15, note: null };
  }
  if (expectation <= budgetMax * 1.08) {
    return { score: 10, note: "Salarisverwachting ligt net boven budget — bespreekbaar." };
  }
  if (expectation > budgetMax * 1.08) {
    return { score: 3, note: "Salarisverwachting boven vacaturebudget." };
  }
  return { score: 8, note: null };
}

export function computeCandidateMatch(
  vacancy: Vacancy,
  candidate: CandidateMatchInput,
  options?: CandidateMatchOptions,
): CandidateMatchResult {
  const roleFit = scoreRoleFit(vacancy, candidate, options);
  const skills = scoreSkillsFit(vacancy, candidate, options);
  const locationFit = scoreLocationFit(vacancy, candidate, options);
  const experienceFit = scoreExperienceFit(vacancy, candidate, options);
  const salary = scoreSalaryFit(vacancy, candidate, options);

  const breakdown: CandidateMatchBreakdown = {
    roleFit,
    skillsFit: skills.score,
    locationFit,
    experienceFit,
    salaryFit: salary.score,
  };

  const matchScore = Math.min(
    100,
    breakdown.roleFit
      + breakdown.skillsFit
      + breakdown.locationFit
      + breakdown.experienceFit
      + breakdown.salaryFit,
  );

  const strongPoints: string[] = [];
  if (skills.matched.length > 0) {
    strongPoints.push(`Sterke skill-match: ${skills.matched.slice(0, 4).join(", ")}.`);
  }
  if (breakdown.roleFit >= 18) {
    strongPoints.push(`Huidige rol sluit aan op ${vacancy.title}.`);
  }
  if (breakdown.experienceFit >= 12 && candidate.experienceYears != null) {
    strongPoints.push(`${candidate.experienceYears} jaar ervaring — passend bij het profiel.`);
  }
  if (breakdown.locationFit >= 12 && candidate.location) {
    strongPoints.push(`Locatie (${candidate.location}) sluit aan op de vacature.`);
  }
  if (breakdown.salaryFit >= 12) {
    strongPoints.push("Salarisverwachting valt binnen het vacaturebudget.");
  }
  if (candidate.availability && !/onbekend/i.test(candidate.availability)) {
    strongPoints.push(`Beschikbaarheid: ${candidate.availability}.`);
  }

  const risks: string[] = [];
  if (skills.missing.length > 0) {
    risks.push(`Mogelijk ontbrekend: ${skills.missing.slice(0, 3).join(", ")}.`);
  }
  if (salary.note) risks.push(salary.note);
  if (breakdown.locationFit <= 4 && vacancy.location && candidate.location) {
    risks.push(`Locatie mismatch: kandidaat (${candidate.location}) vs vacature (${vacancy.location}).`);
  }
  if (candidate.experienceYears == null) {
    risks.push("Ervaring niet volledig bekend — verifiëren in gesprek.");
  }
  if (!candidate.summary?.trim()) {
    risks.push("Beperkte profielinformatie — diepte-interview aanbevolen.");
  }
  if (breakdown.roleFit < 10) {
    risks.push("Roltitel wijkt af — check motivatie en transferable skills.");
  }

  const missingInfo: string[] = [];
  if (!candidate.availability) missingInfo.push("beschikbaarheid");
  if (candidate.salaryExpectationMin == null && candidate.salaryExpectationMax == null) {
    missingInfo.push("salarisverwachting");
  }
  if ((candidate.skills ?? []).length === 0) missingInfo.push("skills");
  if (!candidate.summary) missingInfo.push("profielsamenvatting");

  const filledFields = 6 - missingInfo.length;
  const confidence = options?.evidenceBasedConfidence
    ? Number(Math.min(0.95, 0.32 + filledFields * 0.09).toFixed(2))
    : Number(Math.min(0.95, 0.45 + filledFields * 0.08 + matchScore / 200).toFixed(2));

  if (strongPoints.length === 0) {
    strongPoints.push("Profiel deels passend — nadere screening nodig om fit te bevestigen.");
  }

  return candidateMatchResultSchema.parse({
    matchScore,
    breakdown,
    strongPoints: strongPoints.slice(0, 5),
    risks: risks.slice(0, 5),
    salaryExpectation: formatSalaryRange(
      candidate.salaryExpectationMin,
      candidate.salaryExpectationMax,
    ),
    availability: candidate.availability?.trim() || "Niet opgegeven — navragen",
    missingInfo,
    confidence,
    ...(options?.profileCompleteness != null
      ? { profileCompleteness: options.profileCompleteness }
      : {}),
  });
}

export function toCandidateMatchInput(profile: {
  firstName: string;
  lastName: string;
  candidateCurrentRole?: string | null;
  location?: string | null;
  summary?: string | null;
  skills?: string[];
  experienceYears?: number | null;
  salaryExpectationMin?: number | null;
  salaryExpectationMax?: number | null;
  availability?: string | null;
}): CandidateMatchInput {
  return {
    firstName: profile.firstName,
    lastName: profile.lastName,
    candidateCurrentRole: profile.candidateCurrentRole ?? null,
    location: profile.location ?? null,
    summary: profile.summary ?? null,
    skills: profile.skills ?? [],
    experienceYears: profile.experienceYears ?? null,
    salaryExpectationMin: profile.salaryExpectationMin ?? null,
    salaryExpectationMax: profile.salaryExpectationMax ?? null,
    availability: profile.availability ?? null,
  };
}
