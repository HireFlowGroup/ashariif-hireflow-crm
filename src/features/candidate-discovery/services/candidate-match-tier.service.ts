import type { CandidateMatchResult } from "@/features/candidate-matching/domain/match.types";
import type { ProfileEvidenceAssessment } from "@/features/candidate-discovery/domain/candidate-discovery.types";
import { hasRoleDomainMismatch } from "@/features/candidate-discovery/services/vacancy-role-semantics.service";

export type CandidateMatchTier = "strong_match" | "potential_match" | "needs_review";

const RECRUITMENT_HINT =
  /\b(recruit|talent|werving|hr\b|human resources|acquisition|inhouse recruiter|corporate recruiter)\b/i;

export function hasFunctionRelatedSignal(blob: string): boolean {
  return RECRUITMENT_HINT.test(blob) || blob.trim().length >= 8;
}

/** Alleen aantoonbaar irrelevante profielen uitsluiten (geen rol-/functiespoor). */
export function isDemonstrablyIrrelevantProfile(input: {
  serpTitle: string;
  serpSnippet: string;
  candidateCurrentRole: string | null;
  vacancyTitle: string;
  evidence: ProfileEvidenceAssessment;
}): boolean {
  const blob = `${input.serpTitle} ${input.serpSnippet} ${input.candidateCurrentRole ?? ""}`.toLowerCase();
  const vacancyLower = input.vacancyTitle.toLowerCase();

  if (input.evidence.hasRoleSignal) return false;

  const vacancyWordHit = vacancyLower
    .split(/\s+/)
    .filter((w) => w.length > 3)
    .some((w) => blob.includes(w));

  if (vacancyWordHit) return false;
  if (hasFunctionRelatedSignal(blob)) return false;

  return true;
}

export function classifyCandidateMatchTier(
  match: CandidateMatchResult,
  evidence: ProfileEvidenceAssessment,
  strongMinScore: number,
  potentialMinScore: number,
  serpContext?: { candidateCurrentRole: string | null; serpBlob: string; vacancyTitle: string },
): CandidateMatchTier {
  const hasProof = evidence.hasRoleSignal && evidence.hasSecondarySignal;

  let tier: CandidateMatchTier = "needs_review";

  if (match.matchScore >= strongMinScore && hasProof && match.breakdown.roleFit >= 15) {
    tier = "strong_match";
  } else if (
    evidence.hasRoleSignal
    && (match.matchScore >= potentialMinScore || evidence.hasSecondarySignal || match.breakdown.roleFit >= 12)
  ) {
    tier = "potential_match";
  }

  if (
    serpContext?.candidateCurrentRole
    && hasRoleDomainMismatch(
      `${serpContext.candidateCurrentRole} ${serpContext.serpBlob}`,
      serpContext.vacancyTitle,
    )
  ) {
    tier = "needs_review";
  }

  if (!evidence.hasRoleSignal || !evidence.hasSecondarySignal) {
    tier = "needs_review";
  }

  return tier;
}

export function matchTierLabel(tier: CandidateMatchTier): string {
  switch (tier) {
    case "strong_match":
      return "Strong match";
    case "potential_match":
      return "Potential match";
    default:
      return "Needs review";
  }
}