import type { RecruitmentStatus } from "@/features/candidates/domain/recruitment-status";

export type CandidateId = string & { readonly __brand: "CandidateId" };

export function toCandidateId(value: string): CandidateId {
  return value as CandidateId;
}

export type CandidateStatus =
  | "new"
  | "screening"
  | "interview"
  | "offer"
  | "hired"
  | "rejected";

export type CandidateMatchTier = "strong_match" | "potential_match" | "needs_review";

export type Candidate = {
  id: CandidateId;
  organizationId: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  source: string | null;
  status: CandidateStatus;
  recruitmentStatus: RecruitmentStatus;
  candidateCurrentRole: string | null;
  currentEmployer: string | null;
  location: string | null;
  summary: string | null;
  skills: string[];
  experienceYears: number | null;
  salaryExpectationMin: number | null;
  salaryExpectationMax: number | null;
  availability: string | null;
  ownerId: string | null;
  linkedinUrl: string | null;
  sourcingMatchScore: number | null;
  sourcingMatchTier: CandidateMatchTier | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CandidateVacancyLink = {
  vacancyId: string;
  vacancyTitle: string;
  vacancyLocation: string | null;
  pipelineStage: string;
  linkedAt: string;
  /** True wanneer pipeline_entries bestaat maar vacancies niet (zelfde org-filter). */
  vacancyUnavailable?: boolean;
};

export type CandidateCrmListItem = Candidate & {
  primaryVacancy: CandidateVacancyLink | null;
  /** Aantal vacaturekoppelingen (pipeline_entries) voor deze kandidaat. */
  vacancyLinkCount: number;
};

export type CandidateActivityEntry = {
  at: string;
  label: string;
};

export type CandidateSourcingInsight = {
  proposalId: string;
  vacancyId: string;
  matchScore: number | null;
  matchTier: CandidateMatchTier | null;
  matchRationale: string[];
  evidenceConfidence: number | null;
  profileCompleteness: number | null;
  sourceProvider: string | null;
  sourceQuery: string | null;
  serpTitle: string | null;
  serpUrl: string | null;
};

export type CandidateDetailView = {
  candidate: Candidate;
  vacancies: CandidateVacancyLink[];
  discoveryProposalIds: string[];
  sourcingInsights: CandidateSourcingInsight[];
  activities: CandidateActivityEntry[];
};

export type CreateCandidateFromDiscoveryInput = {
  proposal: import("@/features/candidate-discovery/domain/candidate-discovery.persistence.types").CandidateDiscoveryProposal;
  vacancyId: import("@/features/vacancies/domain").VacancyId;
};

export type CandidateContext = {
  organizationId: string;
  userId: string;
};

export type ListCandidatesInput = {
  limit?: number;
  offset?: number;
  status?: CandidateStatus;
};

export type ListCandidatesResult = {
  candidates: Candidate[];
  total: number;
};
