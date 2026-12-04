import type { CandidateCommunicationDeliveryStatus } from "@/features/candidate-communications/domain/types";
import type { CandidateCommunicationChannel } from "@/features/candidate-communications/domain/types";

export type StudioEditorSnapshot = {
  subject: string;
  bodyText: string;
};

export function isStudioEditorDirty(
  loaded: StudioEditorSnapshot | null,
  current: StudioEditorSnapshot,
): boolean {
  if (!loaded) {
    return current.subject.trim().length > 0 || current.bodyText.trim().length > 0;
  }
  return loaded.subject !== current.subject || loaded.bodyText !== current.bodyText;
}

export function isCommunicationReadOnly(status: CandidateCommunicationDeliveryStatus): boolean {
  return status !== "concept";
}

export type OpenConceptCandidate = {
  id: string;
  deliveryStatus: CandidateCommunicationDeliveryStatus;
  channel: CandidateCommunicationChannel;
  vacancyId: string | null;
};

export function findOpenConceptForContext(
  items: OpenConceptCandidate[],
  input: { vacancyId: string; channel: CandidateCommunicationChannel; excludeId?: string | null },
): OpenConceptCandidate | undefined {
  return items.find(
    (item) =>
      item.deliveryStatus === "concept" &&
      item.channel === input.channel &&
      (item.vacancyId ?? "") === input.vacancyId &&
      item.id !== input.excludeId,
  );
}