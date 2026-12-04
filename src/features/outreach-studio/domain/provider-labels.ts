import type { OutreachStudioGenerateResult } from "@/features/outreach-studio/domain/types";

export function outreachStudioProviderLabel(
  provider: OutreachStudioGenerateResult["provider"] | null | undefined,
): string {
  if (provider === "llm") return "AI-model (LLM)";
  if (provider === "mock") return "Template (mock)";
  return "Nog niet gegenereerd";
}