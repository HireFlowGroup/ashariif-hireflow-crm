import "server-only";

import type { CandidateContext, CandidateId } from "@/features/candidates/domain";
import { toCandidateId } from "@/features/candidates/domain";
import { createCandidateDiscoveryRepository } from "@/features/candidate-discovery/create-candidate-discovery-repository";
import type { CandidateDiscoveryProposal } from "@/features/candidate-discovery/domain/candidate-discovery.persistence.types";
import { createCandidatesServiceFromClient } from "@/features/candidates/create-candidates-service";
import {
  ensureVacancyPipelineLink,
  setVacancyPipelineStage,
} from "@/features/candidates/services/vacancy-pipeline.service";
import type { VacancyPipelineStage } from "@/features/candidates/domain/vacancy-pipeline-stage";
import { toVacancyId } from "@/features/vacancies/domain";
import { createClient } from "@/lib/supabase/server";

export type SaveProposalOptions = {
  addToShortlist?: boolean;
};

export type SaveProposalResult = {
  proposal: CandidateDiscoveryProposal;
  candidateId: CandidateId;
  pipelineLinked: boolean;
  pipelineStage: VacancyPipelineStage;
  alreadySaved: boolean;
};

export async function saveCandidateDiscoveryProposal(
  context: CandidateContext,
  proposalId: string,
  options: SaveProposalOptions = {},
): Promise<SaveProposalResult> {
  const client = await createClient();
  const discoveryRepo = await createCandidateDiscoveryRepository();
  const candidatesService = createCandidatesServiceFromClient(client);

  const proposal = await discoveryRepo.getProposal(context.organizationId, proposalId);
  if (!proposal) {
    throw new Error("Voorstel niet gevonden.");
  }

  const targetStage: VacancyPipelineStage = options.addToShortlist ? "shortlisted" : "discovered";

  if (proposal.approvalStatus === "saved" && proposal.savedCandidateId) {
    const pipelineLinked = await ensureVacancyPipelineLink(client, {
      organizationId: context.organizationId,
      vacancyId: proposal.vacancyId,
      candidateId: proposal.savedCandidateId,
    });
    if (options.addToShortlist) {
      await setVacancyPipelineStage(client, {
        organizationId: context.organizationId,
        vacancyId: proposal.vacancyId,
        candidateId: proposal.savedCandidateId,
      }, "shortlisted");
    }
    return {
      proposal,
      candidateId: toCandidateId(proposal.savedCandidateId),
      pipelineLinked,
      pipelineStage: targetStage,
      alreadySaved: true,
    };
  }

  let existing = await candidatesService.findByLinkedInUrl(context, proposal.linkedinUrl);
  if (!existing) {
    const savedCandidateId = await discoveryRepo.findSavedCandidateIdByVacancyLinkedIn(
      context.organizationId,
      proposal.vacancyId,
      proposal.linkedinUrl,
    );
    if (savedCandidateId) {
      existing = await candidatesService.getCandidate(context, toCandidateId(savedCandidateId));
    }
  }

  const candidate =
    existing
    ?? (await candidatesService.createFromDiscoveryProposal(context, {
      proposal,
      vacancyId: toVacancyId(proposal.vacancyId),
    }));

  const updated = await discoveryRepo.updateProposalStatus({
    proposalId,
    organizationId: context.organizationId,
    approvalStatus: "saved",
    reviewedBy: context.userId,
    savedCandidateId: candidate.id,
  });

  const pipelineLinked = await ensureVacancyPipelineLink(client, {
    organizationId: context.organizationId,
    vacancyId: proposal.vacancyId,
    candidateId: candidate.id,
  }, targetStage);

  if (options.addToShortlist) {
    await setVacancyPipelineStage(client, {
      organizationId: context.organizationId,
      vacancyId: proposal.vacancyId,
      candidateId: candidate.id,
    }, "shortlisted");
  }

  return {
    proposal: updated,
    candidateId: toCandidateId(candidate.id),
    pipelineLinked,
    pipelineStage: targetStage,
    alreadySaved: false,
  };
}