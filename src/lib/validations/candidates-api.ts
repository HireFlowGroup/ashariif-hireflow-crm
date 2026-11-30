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
});

export const bulkUpdateCandidatesBodySchema = z.object({
  candidateIds: z.array(z.string().uuid()).min(1).max(100),
  recruitmentStatus: z.enum(RECRUITMENT_STATUSES),
});

export const mergeCandidatesBodySchema = z.object({
  primaryId: z.string().uuid(),
  mergeIds: z.array(z.string().uuid()).min(1).max(20),
});