import { z } from "zod";

export const candidateCommunicationParamsSchema = z.object({
  candidateId: z.string().uuid(),
});

export const candidateCommunicationItemParamsSchema = z.object({
  candidateId: z.string().uuid(),
  communicationId: z.string().uuid(),
});

export const vacancyCandidateCommunicationParamsSchema = z.object({
  vacancyId: z.string().uuid(),
  candidateId: z.string().uuid(),
});

const channelSchema = z.enum(["linkedin_manual", "email"]);

export const createCandidateCommunicationBodySchema = z.object({
  vacancyId: z.string().uuid().optional().nullable(),
  pipelineEntryId: z.string().uuid().optional().nullable(),
  channel: channelSchema,
  subject: z.string().max(500).default(""),
  bodyText: z.string().max(20_000),
  recipientEmail: z.string().email().optional().nullable(),
  idempotencyKey: z.string().max(200).optional().nullable(),
});

export const updateCandidateCommunicationBodySchema = z.object({
  subject: z.string().max(500).optional(),
  bodyText: z.string().max(20_000).optional(),
  recipientEmail: z.string().email().optional().nullable(),
});

export const linkProviderCommunicationBodySchema = z.object({
  outreachMessageId: z.string().uuid(),
});