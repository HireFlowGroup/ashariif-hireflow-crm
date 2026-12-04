import type { OutreachStudioGenerateResult } from "@/features/outreach-studio/domain/types";

export type OutreachStudioProviderLabelOptions = {
  /** Opgeslagen concept uit DB zonder opgeslagen generatie-provider */
  savedConceptWithoutProvider?: boolean;
};

export function outreachStudioProviderLabel(
  provider: OutreachStudioGenerateResult["provider"] | null | undefined,
  options?: OutreachStudioProviderLabelOptions,
): string {
  if (provider === "llm") return "AI-model (LLM)";
  if (provider === "mock") return "Template (mock)";
  if (options?.savedConceptWithoutProvider) {
    return "Opgeslagen concept (bron onbekend)";
  }
  return "Nog niet gegenereerd";
}