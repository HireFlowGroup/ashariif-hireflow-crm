import type { ParsedSerpProfile, ProfileEvidenceAssessment } from "@/features/candidate-discovery/domain/candidate-discovery.types";

const WEIGHTS: Record<string, number> = {
  candidateCurrentRole: 0.22,
  location: 0.16,
  summary: 0.18,
  skills: 0.18,
  experienceYears: 0.12,
  firstName: 0.07,
  lastName: 0.07,
};

/**
 * Profielcompleetheid — hoeveel relevante velden daadwerkelijk in de SERP-bron staan.
 */
export function computeProfileCompleteness(profile: ParsedSerpProfile): number {
  let score = 0;
  const unknown = new Set(profile.unknownFields);

  if (!unknown.has("candidateCurrentRole") && profile.candidateCurrentRole) score += WEIGHTS.candidateCurrentRole!;
  if (!unknown.has("location") && profile.location) score += WEIGHTS.location!;
  if (!unknown.has("summary") && profile.summary?.trim()) score += WEIGHTS.summary!;
  if (!unknown.has("skills") && profile.skills.length > 0) score += WEIGHTS.skills!;
  if (!unknown.has("experienceYears") && profile.experienceYears != null) score += WEIGHTS.experienceYears!;
  if (!unknown.has("firstName") && profile.firstName !== "Onbekend") score += WEIGHTS.firstName!;
  if (!unknown.has("lastName") && profile.lastName !== "Onbekend") score += WEIGHTS.lastName!;

  let penalty = 0;
  if (profile.firstName === "Onbekend") penalty += 0.08;
  if (profile.lastName === "Onbekend") penalty += 0.08;
  if (unknown.has("skills") || profile.skills.length === 0) penalty += 0.1;

  return Number(Math.min(1, Math.max(0, score - penalty)).toFixed(2));
}

/**
 * Evidence confidence — hoe sterk en controleerbaar is het bewijs voor de rol?
 */
export function computeEvidenceConfidence(
  profile: ParsedSerpProfile,
  evidence: ProfileEvidenceAssessment,
): number {
  let score = 0.2;

  if (evidence.hasRoleSignal) score += 0.18;
  if (evidence.hasSecondarySignal) score += 0.12;

  const substantiveSkills = profile.skills.filter((s) => s.includes(" ") || s.length >= 8);
  if (substantiveSkills.length > 0) score += 0.12;
  else if (profile.skills.length > 0) score += 0.04;

  if (profile.experienceYears != null) score += 0.06;
  if (profile.location) score += 0.06;

  score += computeProfileCompleteness(profile) * 0.22;

  if (evidence.informationStatus === "proven_mismatch") {
    score = Math.min(score, 0.15);
  }

  if (profile.firstName === "Onbekend" || profile.lastName === "Onbekend") {
    score -= 0.08;
  }

  const completeness = computeProfileCompleteness(profile);
  if (completeness < 0.5) {
    score = Math.min(score, 0.62);
  }

  return Number(Math.min(0.82, Math.max(0.1, score)).toFixed(2));
}