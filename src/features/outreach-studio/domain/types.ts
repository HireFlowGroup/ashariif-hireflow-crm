import type { CandidateCommunicationChannel } from "@/features/candidate-communications/domain/types";

export type OutreachStudioLocale = "nl" | "en" | "ar";

export type OutreachStudioTone = "professional" | "warm" | "direct";

export type OutreachStudioGenerateRequest = {
  candidateId: string;
  vacancyId: string;
  channel: CandidateCommunicationChannel;
  locale: OutreachStudioLocale;
  tone: OutreachStudioTone;
  regenerationKey?: string | null;
};

export type OutreachStudioGenerateResult = {
  subject: string;
  bodyText: string;
  factsUsed: string[];
  warnings: string[];
  provider: "mock" | "llm";
  generationId: string;
};

export const OUTREACH_STUDIO_LOCALE_LABELS: Record<OutreachStudioLocale, string> = {
  nl: "Nederlands",
  en: "Engels",
  ar: "Arabisch",
};

export const OUTREACH_STUDIO_TONE_LABELS: Record<OutreachStudioTone, string> = {
  professional: "Professioneel",
  warm: "Warm / persoonlijk",
  direct: "Direct",
};