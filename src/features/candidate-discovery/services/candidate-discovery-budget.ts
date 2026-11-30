import { getCandidateDiscoveryConfig } from "@/features/candidate-discovery/config/candidate-discovery.config";
import type { QuerySearchAttempt } from "@/features/candidate-discovery/domain/candidate-discovery.types";

export type CandidateSourcingBudgetSnapshot = {
  targetCandidateCount: number;
  maxCandidates: number;
  maxQueries: number;
  maxResultsPerQuery: number;
  maxProviderCallsPerRun: number;
  preferredSearchProvider: string;
  providerCallsUsed: number;
  successfulProviderCalls: number;
  estimatedResultsFetched: number;
  queriesPlanned: number;
  queriesExecuted: number;
};

export function buildCandidateSourcingBudgetSnapshot(input: {
  queriesPlanned: number;
  attempts: QuerySearchAttempt[];
}): CandidateSourcingBudgetSnapshot {
  const config = getCandidateDiscoveryConfig();
  const successful = input.attempts.filter((a) => a.success);
  const estimatedResultsFetched = successful.reduce((sum, a) => sum + a.resultCount, 0);

  return {
    targetCandidateCount: config.targetCandidateCount,
    maxCandidates: config.maxCandidates,
    maxQueries: config.maxQueries,
    maxResultsPerQuery: config.maxResultsPerQuery,
    maxProviderCallsPerRun: config.maxProviderCallsPerRun,
    preferredSearchProvider: config.preferredSearchProvider,
    providerCallsUsed: input.attempts.length,
    successfulProviderCalls: successful.length,
    estimatedResultsFetched,
    queriesPlanned: input.queriesPlanned,
    queriesExecuted: input.attempts.length,
  };
}