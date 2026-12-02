import type {
  CandidateCommunication,
  CandidateCommunicationEventMetadata,
  CandidateCommunicationEventType,
} from "@/features/candidate-communications/domain/types";

export type CreateCandidateCommunicationInput = {
  organizationId: string;
  candidateId: string;
  vacancyId: string | null;
  pipelineEntryId: string | null;
  channel: CandidateCommunication["channel"];
  subject: string;
  bodyText: string;
  recipientEmail: string | null;
  createdBy: string;
  idempotencyKey: string | null;
};

export type UpdateCandidateCommunicationInput = {
  subject?: string;
  bodyText?: string;
  recipientEmail?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
};

export interface CandidateCommunicationsRepository {
  findById(organizationId: string, id: string): Promise<CandidateCommunication | null>;
  listByCandidate(
    organizationId: string,
    candidateId: string,
    options?: { vacancyId?: string | null; limit?: number },
  ): Promise<CandidateCommunication[]>;
  create(input: CreateCandidateCommunicationInput): Promise<CandidateCommunication>;
  update(
    organizationId: string,
    id: string,
    patch: UpdateCandidateCommunicationInput & {
      deliveryStatus?: CandidateCommunication["deliveryStatus"];
      sentAt?: string | null;
      failedAt?: string | null;
      failureCode?: string | null;
      outreachMessageId?: string | null;
    },
  ): Promise<CandidateCommunication>;
  isEmailSuppressed(organizationId: string, email: string): Promise<boolean>;
  candidateInOrganization(organizationId: string, candidateId: string): Promise<boolean>;
  vacancyInOrganization(organizationId: string, vacancyId: string): Promise<boolean>;
  pipelineEntryMatches(
    organizationId: string,
    pipelineEntryId: string,
    candidateId: string,
    vacancyId: string,
  ): Promise<boolean>;
  getOutreachMessageStatus(
    organizationId: string,
    outreachMessageId: string,
  ): Promise<{ status: string; sentAt: string | null } | null>;
  appendEvent(input: {
    organizationId: string;
    candidateCommunicationId: string;
    eventType: CandidateCommunicationEventType;
    metadata: CandidateCommunicationEventMetadata;
    createdBy: string | null;
  }): Promise<void>;
  markManualSent(communicationId: string): Promise<CandidateCommunication>;
  linkProviderSent(communicationId: string, outreachMessageId: string): Promise<CandidateCommunication>;
  cancelConcept(communicationId: string): Promise<CandidateCommunication>;
}

export class CandidateCommunicationsRepositoryError extends Error {
  readonly code: "not_found" | "conflict" | "database";

  constructor(message: string, code: CandidateCommunicationsRepositoryError["code"]) {
    super(message);
    this.name = "CandidateCommunicationsRepositoryError";
    this.code = code;
  }
}