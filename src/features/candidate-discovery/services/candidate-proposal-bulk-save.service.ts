import "server-only";

import type { CandidateContext, CandidateId } from "@/features/candidates/domain";
import { toCandidateId } from "@/features/candidates/domain";
import { saveCandidateDiscoveryProposal } from "@/features/candidate-discovery/services/candidate-proposal-save.service";

export type BulkSaveProposalResult = {
  saved: Array<{ proposalId: string; candidateId: CandidateId; pipelineLinked: boolean }>;
  failed: Array<{ proposalId: string; error: string }>;
};

export type BulkSaveProposalOptions = {
  addToShortlist?: boolean;
};

export async function saveCandidateDiscoveryProposalsBulk(
  context: CandidateContext,
  proposalIds: string[],
  options: BulkSaveProposalOptions = {},
): Promise<BulkSaveProposalResult> {
  const uniqueIds = [...new Set(proposalIds)].slice(0, 50);
  const saved: BulkSaveProposalResult["saved"] = [];
  const failed: BulkSaveProposalResult["failed"] = [];

  for (const proposalId of uniqueIds) {
    try {
      const result = await saveCandidateDiscoveryProposal(context, proposalId, options);
      saved.push({
        proposalId,
        candidateId: toCandidateId(result.candidateId),
        pipelineLinked: result.pipelineLinked,
      });
    } catch (error) {
      failed.push({
        proposalId,
        error: error instanceof Error ? error.message : "Opslaan mislukt",
      });
    }
  }

  return { saved, failed };
}