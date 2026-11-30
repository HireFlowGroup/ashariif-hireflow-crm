import type { Database } from "@/types/database";
import type { Candidate, CandidateId, CandidateMatchTier, CandidateStatus } from "@/features/candidates/domain";
import { toCandidateId } from "@/features/candidates/domain";
import type { RecruitmentStatus } from "@/features/candidates/domain/recruitment-status";
import { isRecruitmentStatus } from "@/features/candidates/domain/recruitment-status";

type CandidateRow = Database["public"]["Tables"]["candidates"]["Row"] & {
  candidate_current_role?: string | null;
  location?: string | null;
  summary?: string | null;
  skills?: unknown;
  experience_years?: number | null;
  salary_expectation_min?: number | null;
  salary_expectation_max?: number | null;
  availability?: string | null;
  owner_id?: string | null;
  linkedin_url?: string | null;
  current_employer?: string | null;
  sourcing_match_score?: number | null;
  sourcing_match_tier?: string | null;
  recruitment_status?: string | null;
  notes?: string | null;
};

function parseSkills(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

export function mapCandidateRowToDomain(row: CandidateRow): Candidate {
  return {
    id: toCandidateId(row.id),
    organizationId: row.organization_id,
    firstName: row.first_name,
    lastName: row.last_name,
    email: row.email,
    phone: row.phone,
    source: row.source,
    status: row.status as CandidateStatus,
    recruitmentStatus: isRecruitmentStatus(row.recruitment_status ?? "")
      ? (row.recruitment_status as RecruitmentStatus)
      : "new",
    candidateCurrentRole: row.candidate_current_role ?? null,
    currentEmployer: row.current_employer ?? null,
    location: row.location ?? null,
    summary: row.summary ?? null,
    skills: parseSkills(row.skills),
    experienceYears: row.experience_years ?? null,
    salaryExpectationMin: row.salary_expectation_min ?? null,
    salaryExpectationMax: row.salary_expectation_max ?? null,
    availability: row.availability ?? null,
    ownerId: row.owner_id ?? null,
    linkedinUrl: row.linkedin_url ?? null,
    sourcingMatchScore: row.sourcing_match_score ?? null,
    sourcingMatchTier:
      row.sourcing_match_tier === "strong_match"
      || row.sourcing_match_tier === "potential_match"
      || row.sourcing_match_tier === "needs_review"
        ? (row.sourcing_match_tier as CandidateMatchTier)
        : null,
    notes: row.notes ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function buildCandidateInsertFromDiscovery(input: {
  organizationId: string;
  ownerId: string;
    proposal: {
    firstName: string;
    lastName: string;
    candidateCurrentRole: string | null;
    currentEmployer?: string | null;
    location: string | null;
    summary: string | null;
    skills: string[];
    experienceYears: number | null;
    linkedinUrl: string;
    sourceProvider: string | null;
    matchScore: number;
    matchTier?: CandidateMatchTier | null;
  };
}): CandidateRow {
  const verified = new Date().toISOString();
  return {
    organization_id: input.organizationId,
    first_name: input.proposal.firstName,
    last_name: input.proposal.lastName,
    email: null,
    phone: null,
    source: `linkedin_xray:${input.proposal.sourceProvider ?? "serp"}`,
    status: "new",
    candidate_current_role: input.proposal.candidateCurrentRole,
    current_employer: input.proposal.currentEmployer ?? null,
    location: input.proposal.location,
    summary:
      [
        input.proposal.summary,
        input.proposal.currentEmployer ? `Werkgever (SERP): ${input.proposal.currentEmployer}` : null,
        `LinkedIn (geverifieerd ${verified.slice(0, 10)}): ${input.proposal.linkedinUrl}`,
        `Matchscore bij sourcing: ${input.proposal.matchScore}`,
      ]
        .filter(Boolean)
        .join("\n")
        .slice(0, 4000) || null,
    skills: input.proposal.skills,
    experience_years: input.proposal.experienceYears,
    salary_expectation_min: null,
    salary_expectation_max: null,
    availability: null,
    owner_id: input.ownerId,
    linkedin_url: input.proposal.linkedinUrl,
    sourcing_match_score: input.proposal.matchScore,
    sourcing_match_tier: input.proposal.matchTier ?? null,
    recruitment_status: "new",
    notes: null,
  } as CandidateRow;
}
