import { z } from "zod";

import { RECRUITMENT_STATUSES } from "@/features/candidates/domain/recruitment-status";
import { VACANCY_PIPELINE_STAGES } from "@/features/candidates/domain/vacancy-pipeline-stage";

export const candidateIdParamsSchema = z.object({
  candidateId: z.string().uuid(),
});

export const updateCandidateBodySchema = z.object({
  recruitmentStatus: z.enum(RECRUITMENT_STATUSES).optional(),
  notes: z.string().max(8000).nullable().optional(),
});

export const listCandidatesQuerySchema = z.object({
  vacancyId: z.string().uuid().optional(),
  savedOnly: z.coerce.boolean().optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
  offset: z.coerce.number().int().min(0).optional(),
  search: z.string().max(200).optional(),
  location: z.string().max(120).optional(),
  recruitmentStatus: z.enum(RECRUITMENT_STATUSES).optional(),
  matchTier: z.enum(["strong_match", "potential_match", "needs_review"]).optional(),
  minMatchScore: z.coerce.number().int().min(0).max(100).optional(),
  sort: z.enum(["score_desc", "score_asc", "updated_desc", "updated_asc"]).optional(),
  shortlistOnly: z.coerce.boolean().optional(),
  hideUnverifiedNames: z.coerce.boolean().optional(),
  pipelineStage: z.enum(VACANCY_PIPELINE_STAGES).optional(),
});

export const vacancyCandidateParamsSchema = z.object({
  vacancyId: z.string().uuid(),
  candidateId: z.string().uuid(),
});

export const updateVacancyCandidateBodySchema = z.object({
  pipelineStage: z.enum(VACANCY_PIPELINE_STAGES).optional(),
  notes: z.string().max(8000).nullable().optional(),
}).refine((value) => value.pipelineStage != null || value.notes !== undefined, {
  message: "Geef een pipelinestatus en/of notities op.",
});

export const bulkUpdateCandidatesBodySchema = z
  .object({
    candidateIds: z.array(z.string().uuid()).min(1).max(100),
    recruitmentStatus: z.enum(RECRUITMENT_STATUSES).optional(),
    vacancyId: z.string().uuid().optional(),
    pipelineStage: z.enum(VACANCY_PIPELINE_STAGES).optional(),
  })
  .refine(
    (value) =>
      (value.vacancyId && value.pipelineStage)
      || (!value.vacancyId && value.recruitmentStatus),
    {
      message: "Geef recruitmentStatus op, of vacancyId + pipelineStage.",
    },
  );

export const mergeCandidatesBodySchema = z.object({
  primaryId: z.string().uuid(),
  mergeIds: z.array(z.string().uuid()).min(1).max(20),
});

/** Initiële vacaturefase bij koppelen bestaande kandidaat (geen sourcing). */
export const LINK_VACANCY_INITIAL_STAGES = ["discovered", "shortlisted"] as const;

export const linkCandidatesToVacancyBodySchema = z.object({
  candidateIds: z.array(z.string().uuid()).min(1).max(50),
  pipelineStage: z.enum(LINK_VACANCY_INITIAL_STAGES),
});

export const vacancyIdParamsSchema = z.object({
  vacancyId: z.string().uuid("Ongeldige vacature."),
});