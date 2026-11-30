import type { ParsedSerpProfile, ProfileEvidenceAssessment } from "@/features/candidate-discovery/domain/candidate-discovery.types";

const PROFILE_FIELDS = [
  "candidateCurrentRole",
  "location",
  "summary",
  "skills",
  "experienceYears",
] as const;

/**
 * Confidence = betrouwbaarheid/volledigheid van bewijs (los van inhoudelijke matchScore).
 */
export function computeEvidenceConfidence(
  profile: ParsedSerpProfile,
  evidence: ProfileEvidenceAssessment,
): number {
  let score = 0.3;
  if (evidence.hasRoleSignal) score += 0.22;
  if (evidence.hasSecondarySignal) score += 0.18;

  const unknown = new Set(profile.unknownFields);
  const knownCount = PROFILE_FIELDS.filter((f) => !unknown.has(f)).length;
  score += knownCount * 0.06;

  if (profile.firstName !== "Onbekend" && profile.lastName !== "Onbekend") {
    score += 0.05;
  }

  return Number(Math.min(0.95, score).toFixed(2));
}