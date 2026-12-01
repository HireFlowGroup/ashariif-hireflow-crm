import { z } from "zod";

export const outreachStudioGenerateBodySchema = z.object({
  candidateId: z.string().uuid(),
  vacancyId: z.string().uuid(),
  channel: z.enum(["linkedin_manual", "email"]),
  locale: z.enum(["nl", "en", "ar"]),
  tone: z.enum(["professional", "warm", "direct"]),
  regenerationKey: z.string().max(120).optional().nullable(),
});