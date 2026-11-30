const parsePositiveInt = (value: string | undefined, fallback: number): number => {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const QUERY_HARD_CAP = 20;

/** Candidate Discovery — configureerbaar API-budget; geen onbeperkte runs. */
export function getCandidateDiscoveryConfig() {
  const maxQueriesRequested = parsePositiveInt(process.env.CANDIDATE_DISCOVERY_MAX_QUERIES, 12);
  const maxProviderCalls = parsePositiveInt(
    process.env.CANDIDATE_DISCOVERY_MAX_PROVIDER_CALLS_PER_RUN,
    Math.min(12, maxQueriesRequested),
  );

  return {
    enabled: process.env.CANDIDATE_DISCOVERY_ENABLED !== "false",
    targetCandidateCount: parsePositiveInt(process.env.CANDIDATE_DISCOVERY_TARGET_COUNT, 25),
    maxCandidates: parsePositiveInt(process.env.CANDIDATE_DISCOVERY_MAX_CANDIDATES, 30),
    maxQueries: Math.min(QUERY_HARD_CAP, maxQueriesRequested, maxProviderCalls),
    maxResultsPerQuery: Math.min(
      10,
      parsePositiveInt(process.env.CANDIDATE_DISCOVERY_MAX_RESULTS_PER_QUERY, 10),
    ),
    maxProviderCallsPerRun: maxProviderCalls,
    minMatchScore: parsePositiveInt(process.env.CANDIDATE_DISCOVERY_MIN_MATCH_SCORE, 38),
    runTimeoutMs: parsePositiveInt(process.env.CANDIDATE_DISCOVERY_RUN_TIMEOUT_MS, 120_000),
    preferredSearchProvider:
      (process.env.CANDIDATE_DISCOVERY_SEARCH_PROVIDER ?? "serpapi").trim().toLowerCase() || "serpapi",
    linkedInProfileSiteConstraint: "site:linkedin.com/in",
  } as const;
}

export type CandidateDiscoveryConfig = ReturnType<typeof getCandidateDiscoveryConfig>;