export type CandidateCommunicationChannel = "linkedin_manual" | "email";

export type CandidateCommunicationDeliveryStatus =
  | "concept"
  | "manual_sent"
  | "provider_sent"
  | "failed"
  | "cancelled";

export type CandidateCommunicationEventType =
  | "created"
  | "updated"
  | "approved"
  | "manual_sent_recorded"
  | "provider_linked"
  | "failed"
  | "cancelled"
  | "opt_out_blocked";

export type CandidateCommunication = {
  id: string;
  organizationId: string;
  candidateId: string;
  vacancyId: string | null;
  pipelineEntryId: string | null;
  channel: CandidateCommunicationChannel;
  deliveryStatus: CandidateCommunicationDeliveryStatus;
  subject: string;
  bodyText: string;
  recipientEmail: string | null;
  outreachMessageId: string | null;
  failureCode: string | null;
  idempotencyKey: string | null;
  createdBy: string;
  approvedBy: string | null;
  approvedAt: string | null;
  sentAt: string | null;
  failedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CandidateCommunicationEventMetadata = {
  channel?: CandidateCommunicationChannel;
  fromStatus?: CandidateCommunicationDeliveryStatus;
  toStatus?: CandidateCommunicationDeliveryStatus;
  reasonCode?: string;
};

export const DELIVERY_STATUS_LABELS: Record<CandidateCommunicationDeliveryStatus, string> = {
  concept: "Concept — niet verzonden",
  manual_sent: "Handmatig verzonden",
  provider_sent: "Verzonden via e-mailprovider",
  failed: "Mislukt",
  cancelled: "Geannuleerd",
};

export const CHANNEL_LABELS: Record<CandidateCommunicationChannel, string> = {
  linkedin_manual: "LinkedIn (handmatig)",
  email: "E-mail",
};