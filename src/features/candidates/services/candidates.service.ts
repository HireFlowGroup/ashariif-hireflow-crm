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
import type { RecruitmentStatus } from "@/features/candidates/domain/recruitment-status";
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
    input: { vacancyId?: string; limit?: number; offset?: number; savedOnly?: boolean } = {},
  ): Promise<{ items: CandidateCrmListItem[]; total: number }> {
    return this.repository.listCrm(context.organizationId, input);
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
}
