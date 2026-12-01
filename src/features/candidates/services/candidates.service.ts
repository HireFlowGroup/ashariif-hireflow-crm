import type {
  Candidate,
  CandidateContext,
  CandidateCrmListItem,
  CandidateDetailView,
  CandidateId,
  CreateCandidateFromDiscoveryInput,
  ListCandidatesInput,
  ListCandidatesResult,
} from "@/features/candidates/domain";
import type { ListCrmCandidatesInput } from "@/features/candidates/domain/crm-list.types";
import type { RecruitmentStatus } from "@/features/candidates/domain/recruitment-status";
import type { VacancyPipelineStage } from "@/features/candidates/domain/vacancy-pipeline-stage";
import {
  applyCrmListFilters,
  findDuplicateCandidateGroups,
} from "@/features/candidates/services/crm-list-filters";
import type { CandidatesRepository } from "@/features/candidates/repositories/candidates.repository";
import { CandidatesServiceError } from "@/features/candidates/repositories/errors";

export class CandidatesService {
  constructor(private readonly repository: CandidatesRepository) {}

  async getCandidate(context: CandidateContext, candidateId: CandidateId): Promise<Candidate> {
    const candidate = await this.repository.getById(context.organizationId, candidateId);
    if (!candidate) {
      throw new CandidatesServiceError("Kandidaat niet gevonden.");
    }
    return candidate;
  }

  async listCandidates(
    context: CandidateContext,
    input: ListCandidatesInput = {},
  ): Promise<ListCandidatesResult> {
    return this.repository.list(context.organizationId, input);
  }

  async findByLinkedInUrl(context: CandidateContext, linkedinUrl: string): Promise<Candidate | null> {
    return this.repository.findByLinkedInUrl(context.organizationId, linkedinUrl);
  }

  async createFromDiscoveryProposal(
    context: CandidateContext,
    input: CreateCandidateFromDiscoveryInput,
  ): Promise<Candidate> {
    return this.repository.createFromDiscovery(context.organizationId, context.userId, input);
  }

  async listCrmCandidates(
    context: CandidateContext,
    input: ListCrmCandidatesInput = {},
  ): Promise<{ items: CandidateCrmListItem[]; total: number }> {
    const limit = input.limit ?? 200;
    const raw = await this.repository.listCrm(context.organizationId, {
      ...input,
      limit: 400,
      offset: 0,
    });
    const filtered = applyCrmListFilters(raw.items, input);
    const slice = filtered.slice(input.offset ?? 0, (input.offset ?? 0) + limit);
    return { items: slice, total: filtered.length };
  }

  async listCrmDuplicateGroups(context: CandidateContext) {
    const { items } = await this.listCrmCandidates(context, {
      savedOnly: true,
      limit: 500,
      hideUnverifiedNames: false,
    });
    return findDuplicateCandidateGroups(items);
  }

  async bulkUpdateRecruitmentStatus(
    context: CandidateContext,
    candidateIds: CandidateId[],
    recruitmentStatus: RecruitmentStatus,
  ): Promise<number> {
    return this.repository.bulkUpdateRecruitmentStatus(
      context.organizationId,
      candidateIds,
      recruitmentStatus,
    );
  }

  async bulkUpdateVacancyPipelineStage(
    context: CandidateContext,
    vacancyId: string,
    candidateIds: CandidateId[],
    pipelineStage: VacancyPipelineStage,
  ): Promise<number> {
    return this.repository.bulkUpdateVacancyPipelineStage(
      context.organizationId,
      vacancyId,
      candidateIds,
      pipelineStage,
    );
  }

  async updateVacancyPipelineStage(
    context: CandidateContext,
    vacancyId: string,
    candidateId: CandidateId,
    pipelineStage: VacancyPipelineStage,
  ): Promise<boolean> {
    return this.repository.updateVacancyPipelineStage(
      context.organizationId,
      vacancyId,
      candidateId,
      pipelineStage,
    );
  }

  async updateCandidateCrm(
    context: CandidateContext,
    candidateId: CandidateId,
    patch: { recruitmentStatus?: RecruitmentStatus; notes?: string | null },
  ): Promise<Candidate> {
    return this.repository.updateCrmFields(context.organizationId, candidateId, patch);
  }

  async getCandidateDetail(
    context: CandidateContext,
    candidateId: CandidateId,
  ): Promise<CandidateDetailView> {
    const detail = await this.repository.getDetail(context.organizationId, candidateId);
    if (!detail) {
      throw new CandidatesServiceError("Kandidaat niet gevonden.");
    }
    return detail;
  }

  async linkCandidatesToVacancy(
    context: CandidateContext,
    vacancyId: string,
    candidateIds: CandidateId[],
    initialStage: VacancyPipelineStage,
  ): Promise<{
    linked: number;
    alreadyLinked: CandidateId[];
    failed: Array<{ candidateId: CandidateId; reason: string }>;
  }> {
    if (initialStage !== "discovered" && initialStage !== "shortlisted") {
      throw new CandidatesServiceError("Alleen Gevonden of Shortlist is toegestaan bij koppelen.");
    }

    return this.repository.linkCandidatesToVacancy(
      context.organizationId,
      vacancyId,
      candidateIds,
      initialStage,
    );
  }
}
