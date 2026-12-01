import type {
  Candidate,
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

export interface CandidatesRepository {
  getById(organizationId: string, candidateId: CandidateId): Promise<Candidate | null>;
  list(organizationId: string, input: ListCandidatesInput): Promise<ListCandidatesResult>;
  findByLinkedInUrl(organizationId: string, linkedinUrl: string): Promise<Candidate | null>;
  createFromDiscovery(
    organizationId: string,
    userId: string,
    input: CreateCandidateFromDiscoveryInput,
  ): Promise<Candidate>;
  listCrm(organizationId: string, input: ListCrmCandidatesInput): Promise<{ items: CandidateCrmListItem[]; total: number }>;
  bulkUpdateRecruitmentStatus(
    organizationId: string,
    candidateIds: CandidateId[],
    recruitmentStatus: RecruitmentStatus,
  ): Promise<number>;
  bulkUpdateVacancyPipelineStage(
    organizationId: string,
    vacancyId: string,
    candidateIds: CandidateId[],
    pipelineStage: VacancyPipelineStage,
  ): Promise<number>;
  updateVacancyPipelineStage(
    organizationId: string,
    vacancyId: string,
    candidateId: CandidateId,
    pipelineStage: VacancyPipelineStage,
  ): Promise<boolean>;
  updateCrmFields(
    organizationId: string,
    candidateId: CandidateId,
    patch: { recruitmentStatus?: RecruitmentStatus; notes?: string | null },
  ): Promise<Candidate>;
  getDetail(organizationId: string, candidateId: CandidateId): Promise<CandidateDetailView | null>;
  linkCandidatesToVacancy(
    organizationId: string,
    vacancyId: string,
    candidateIds: CandidateId[],
    initialStage: VacancyPipelineStage,
  ): Promise<{
    linked: number;
    alreadyLinked: CandidateId[];
    failed: Array<{ candidateId: CandidateId; reason: string }>;
  }>;
}
