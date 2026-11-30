import { z } from "zod";

import { RECRUITMENT_STATUSES } from "@/features/candidates/domain/recruitment-status";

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
  limit: z.coerce.number().int().min(1).max(200).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});