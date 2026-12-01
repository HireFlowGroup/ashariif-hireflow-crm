import type { RecruitmentStatus } from "@/features/candidates/domain/recruitment-status";
import type { CandidateMatchTier } from "@/features/candidates/domain/candidate";
import type { VacancyPipelineStage } from "@/features/candidates/domain/vacancy-pipeline-stage";

export type CrmListSort = "score_desc" | "score_asc" | "updated_desc" | "updated_asc";

export type ListCrmCandidatesInput = {
  vacancyId?: string;
  limit?: number;
  offset?: number;
  savedOnly?: boolean;
  search?: string;
  location?: string;
  recruitmentStatus?: RecruitmentStatus;
  matchTier?: CandidateMatchTier;
  minMatchScore?: number;
  sort?: CrmListSort;
  hideUnverifiedNames?: boolean;
  shortlistOnly?: boolean;
  pipelineStage?: VacancyPipelineStage;
};