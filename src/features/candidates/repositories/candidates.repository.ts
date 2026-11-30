import type {
  Candidate,
  CandidateCrmListItem,
  CandidateDetailView,
  CandidateId,
  CreateCandidateFromDiscoveryInput,
  ListCandidatesInput,
  ListCandidatesResult,
} from "@/features/candidates/domain";
import type { RecruitmentStatus } from "@/features/candidates/domain/recruitment-status";

export interface CandidatesRepository {
  getById(organizationId: string, candidateId: CandidateId): Promise<Candidate | null>;
  list(organizationId: string, input: ListCandidatesInput): Promise<ListCandidatesResult>;
  findByLinkedInUrl(organizationId: string, linkedinUrl: string): Promise<Candidate | null>;
  createFromDiscovery(
    organizationId: string,
    userId: string,
    input: CreateCandidateFromDiscoveryInput,
  ): Promise<Candidate>;
  listCrm(
    organizationId: string,
    input: { vacancyId?: string; limit?: number; offset?: number; savedOnly?: boolean },
  ): Promise<{ items: CandidateCrmListItem[]; total: number }>;
  updateCrmFields(
    organizationId: string,
    candidateId: CandidateId,
    patch: { recruitmentStatus?: RecruitmentStatus; notes?: string | null },
  ): Promise<Candidate>;
  getDetail(organizationId: string, candidateId: CandidateId): Promise<CandidateDetailView | null>;
}
