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
  if (input.evidence.informationStatus === "proven_mismatch") return true;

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
  serpContext?: {
    candidateCurrentRole: string | null;
    serpBlob: string;
    vacancyTitle: string;
    evidenceConfidence: number;
    profileCompleteness: number;
  },
): CandidateMatchTier {
  let tier: CandidateMatchTier = "needs_review";

  const domainMismatch =
    serpContext?.candidateCurrentRole != null
    && hasRoleDomainMismatch(
      `${serpContext.candidateCurrentRole} ${serpContext.serpBlob}`,
      serpContext.vacancyTitle,
    );

  const roleStrong =
    match.breakdown.roleFit >= 18
    && evidence.hasRoleSignal
    && evidence.hasSecondarySignal;

  const canBeStrong =
    match.matchScore >= strongMinScore
    && roleStrong
    && match.breakdown.skillsFit >= 10
    && (serpContext?.evidenceConfidence ?? 0) >= 0.55
    && (serpContext?.profileCompleteness ?? 0) >= 0.48
    && evidence.informationStatus === "adequate"
    && !domainMismatch;

  if (canBeStrong) {
    tier = "strong_match";
  } else if (
    evidence.hasRoleSignal
    && !domainMismatch
  ) {
    const potential =
      match.matchScore >= potentialMinScore
      || (match.breakdown.roleFit >= 12 && evidence.hasSecondarySignal);
    if (potential) tier = "potential_match";
  }

  if (domainMismatch || !evidence.hasRoleSignal || !evidence.hasSecondarySignal) {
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

export function matchTierLabelNl(tier: CandidateMatchTier): string {
  switch (tier) {
    case "strong_match":
      return "Sterke match";
    case "potential_match":
      return "Potentiële match";
    default:
      return "Handmatig beoordelen";
  }
}