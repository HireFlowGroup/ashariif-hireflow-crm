import { getCandidateDiscoveryConfig } from "@/features/candidate-discovery/config/candidate-discovery.config";
import type {
  CandidateDiscoveryRankOutcome,
  CandidateDiscoverySearchOutcome,
  RankedCandidateProposal,
} from "@/features/candidate-discovery/domain/candidate-discovery.types";
import { computeCandidateMatch } from "@/features/candidate-matching/services/candidate-matcher.service";
import type { Vacancy } from "@/features/vacancies/domain";
import {
  classifyCandidateMatchTier,
  isDemonstrablyIrrelevantProfile,
  matchTierLabelNl,
} from "@/features/candidate-discovery/services/candidate-match-tier.service";
import { parseSerpToCandidateProfile } from "@/features/candidate-discovery/services/serp-to-candidate-profile.parser";
import { assessProfileEvidence } from "@/features/candidate-discovery/services/profile-evidence.service";
import type { CandidateDiscoveryQueryPlan } from "@/features/candidate-discovery/domain/candidate-discovery.types";
import {
  computeEvidenceConfidence,
  computeProfileCompleteness,
} from "@/features/candidate-discovery/services/match-evidence-confidence.service";
import type { CandidateMatchResult } from "@/features/candidate-matching/domain/match.types";
import type { ProfileEvidenceAssessment } from "@/features/candidate-discovery/domain/candidate-discovery.types";
import type { ParsedSerpProfile } from "@/features/candidate-discovery/domain/candidate-discovery.types";
import type { CandidateMatchTier } from "@/features/candidate-discovery/services/candidate-match-tier.service";

const STRONG_MIN_SCORE = 63;
const POTENTIAL_MIN_SCORE = 28;

const TIER_ORDER = { strong_match: 0, potential_match: 1, needs_review: 2 } as const;

function buildMatchRationale(input: {
  profile: ParsedSerpProfile;
  evidence: ProfileEvidenceAssessment;
  match: CandidateMatchResult;
  tier: CandidateMatchTier;
  profileCompleteness: number;
}): string[] {
  const { profile, evidence, match, tier, profileCompleteness } = input;
  const lines: string[] = [];

  lines.push(`Beoordeling: ${matchTierLabelNl(tier)} — u bepaalt de uiteindelijke selectie.`);
  lines.push(
    `Matchscore: ${match.matchScore}/100 (functie ${match.breakdown.roleFit}/25, vaardigheden ${match.breakdown.skillsFit}/30, locatie ${match.breakdown.locationFit}/15, ervaring ${match.breakdown.experienceFit}/15, salaris ${match.breakdown.salaryFit}/15).`,
  );
  lines.push(
    `Betrouwbaarheid bewijs: ${(match.confidence * 100).toFixed(0)}% — gebaseerd op wat in het zoekresultaat staat.`,
  );
  lines.push(
    `Profielcompleetheid: ${(profileCompleteness * 100).toFixed(0)}% — ontbrekende velden betekenen niet automatisch afwijzing.`,
  );

  if (evidence.informationStatus === "proven_mismatch") {
    lines.push("Bewezen afwijking: functie past niet bij deze vacature.");
  } else if (evidence.informationStatus === "insufficient_evidence") {
    lines.push("Onvoldoende informatie in bron — handmatig verifiëren.");
  }

  for (const signal of evidence.secondarySignals) {
    lines.push(signal.endsWith(".") ? signal : `${signal}.`);
  }

  if (profile.relevantExperience) {
    lines.push(`Ervaring (snippet): ${profile.relevantExperience}`);
  }

  if (match.strongPoints.length > 0) {
    lines.push(...match.strongPoints.slice(0, 2).map((p) => `Pluspunt: ${p}`));
  }
  if (match.risks.length > 0) {
    lines.push(...match.risks.slice(0, 2).map((r) => `Let op: ${r}`));
  }
  if (profile.unknownFields.length > 0) {
    const readable = profile.unknownFields.filter((f) =>
      ["location", "experienceYears", "skills", "summary", "salary", "availability"].includes(f),
    );
    if (readable.length > 0) {
      lines.push(`Nog niet zichtbaar in bron: ${readable.join(", ")}.`);
    }
  }

  return lines;
}

export type RankDiscoveryInput = {
  vacancy: Vacancy;
  queryPlan: CandidateDiscoveryQueryPlan;
  searchOutcome: CandidateDiscoverySearchOutcome;
  minMatchScore?: number;
  maxCandidates?: number;
};

export function rankCandidateDiscoveryResults(input: RankDiscoveryInput): CandidateDiscoveryRankOutcome {
  const config = getCandidateDiscoveryConfig();
  const maxCandidates = input.maxCandidates ?? config.maxCandidates;

  const seen = new Set<string>();
  let belowMinScoreCount = 0;
  let irrelevantCount = 0;
  let ineligibleCount = 0;
  let duplicateUrlCount = 0;

  const scored: Array<{
    profile: ParsedSerpProfile;
    match: CandidateMatchResult;
    tier: CandidateMatchTier;
    rationale: string[];
    sourceQuery: string;
    providerId: string | null;
  }> = [];

  for (const item of input.searchOutcome.items) {
    const profile = parseSerpToCandidateProfile({
      item: { title: item.title, url: item.url, description: item.description },
      vacancySkillTerms: input.queryPlan.skillTerms,
      vacancyLocation: input.queryPlan.locationHint,
    });
    if (!profile) continue;

    if (seen.has(profile.linkedinUrl)) {
      duplicateUrlCount += 1;
      continue;
    }
    seen.add(profile.linkedinUrl);

    const evidence = assessProfileEvidence(input.vacancy, profile);

    if (!evidence.eligibleForRanking) {
      ineligibleCount += 1;
      continue;
    }

    if (
      isDemonstrablyIrrelevantProfile({
        serpTitle: profile.serpTitle,
        serpSnippet: profile.serpSnippet,
        candidateCurrentRole: profile.candidateCurrentRole,
        vacancyTitle: input.vacancy.title,
        evidence,
      })
    ) {
      irrelevantCount += 1;
      continue;
    }

    const profileCompleteness = computeProfileCompleteness(profile);

    const matchInput = {
      firstName: profile.firstName,
      lastName: profile.lastName,
      candidateCurrentRole: profile.candidateCurrentRole,
      location: profile.location,
      summary: profile.summary,
      skills: profile.skills,
      experienceYears: profile.experienceYears,
      salaryExpectationMin: null,
      salaryExpectationMax: null,
      availability: null,
    };

    const baseMatch = computeCandidateMatch(input.vacancy, matchInput, {
      treatUnknownAsZero: true,
      evidenceBasedConfidence: true,
      profileCompleteness,
    });
    const match: CandidateMatchResult = {
      ...baseMatch,
      confidence: computeEvidenceConfidence(profile, evidence),
      profileCompleteness,
    };

    const tier = classifyCandidateMatchTier(match, evidence, STRONG_MIN_SCORE, POTENTIAL_MIN_SCORE, {
      candidateCurrentRole: profile.candidateCurrentRole,
      serpBlob: `${profile.serpTitle} ${profile.serpSnippet}`,
      vacancyTitle: input.vacancy.title,
      evidenceConfidence: match.confidence,
      profileCompleteness,
    });

    if (match.matchScore < POTENTIAL_MIN_SCORE && tier === "needs_review" && !evidence.hasRoleSignal) {
      belowMinScoreCount += 1;
    }

    const rationale = buildMatchRationale({ profile, evidence, match, tier, profileCompleteness });

    scored.push({
      profile,
      match,
      tier,
      rationale,
      sourceQuery: item.sourceQuery,
      providerId: item.sourceProvider,
    });
  }

  scored.sort((a, b) => {
    const tierDiff = TIER_ORDER[a.tier] - TIER_ORDER[b.tier];
    if (tierDiff !== 0) return tierDiff;
    if (b.match.matchScore !== a.match.matchScore) {
      return b.match.matchScore - a.match.matchScore;
    }
    return b.match.confidence - a.match.confidence;
  });

  const proposals: RankedCandidateProposal[] = scored.slice(0, maxCandidates).map((row, index) => ({
    rank: index + 1,
    matchTier: row.tier,
    linkedinUrl: row.profile.linkedinUrl,
    profile: row.profile,
    matchInput: {
      firstName: row.profile.firstName,
      lastName: row.profile.lastName,
      candidateCurrentRole: row.profile.candidateCurrentRole,
      location: row.profile.location,
      summary: row.profile.summary,
      skills: row.profile.skills,
      experienceYears: row.profile.experienceYears,
      salaryExpectationMin: null,
      salaryExpectationMax: null,
      availability: null,
    },
    match: row.match,
    matchRationale: row.rationale,
    sourceQuery: row.sourceQuery,
    sourceProvider: row.providerId,
  }));

  return {
    proposals,
    belowMinScoreCount,
    ineligibleCount,
    irrelevantCount,
    duplicateUrlCount,
    minMatchScoreUsed: input.minMatchScore ?? config.minMatchScore,
  };
}