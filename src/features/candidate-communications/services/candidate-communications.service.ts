import "server-only";

import type { AuthenticatedServiceContext } from "@/lib/api/authenticated-context";
import type {
  CandidateCommunication,
  CandidateCommunicationChannel,
} from "@/features/candidate-communications/domain/types";
import type { CandidateCommunicationsRepository } from "@/features/candidate-communications/repositories/candidate-communications.repository";
import { CandidateCommunicationsRepositoryError } from "@/features/candidate-communications/repositories/candidate-communications.repository";

export class CandidateCommunicationsError extends Error {
  readonly code:
    | "not_found"
    | "forbidden"
    | "invalid_state"
    | "opt_out"
    | "conflict"
    | "duplicate_provider";

  constructor(message: string, code: CandidateCommunicationsError["code"]) {
    super(message);
    this.name = "CandidateCommunicationsError";
    this.code = code;
  }
}

export type CreateConceptInput = {
  vacancyId?: string | null;
  pipelineEntryId?: string | null;
  channel: CandidateCommunicationChannel;
  subject: string;
  bodyText: string;
  recipientEmail?: string | null;
  idempotencyKey?: string | null;
};

export class CandidateCommunicationsService {
  constructor(private readonly repository: CandidateCommunicationsRepository) {}

  async listForCandidate(
    context: AuthenticatedServiceContext,
    candidateId: string,
    options?: { vacancyId?: string | null },
  ): Promise<CandidateCommunication[]> {
    const exists = await this.repository.candidateInOrganization(context.organizationId, candidateId);
    if (!exists) {
      throw new CandidateCommunicationsError("Kandidaat niet gevonden", "not_found");
    }
    return this.repository.listByCandidate(context.organizationId, candidateId, {
      vacancyId: options?.vacancyId,
    });
  }

  async createConcept(
    context: AuthenticatedServiceContext,
    candidateId: string,
    input: CreateConceptInput,
  ): Promise<CandidateCommunication> {
    const exists = await this.repository.candidateInOrganization(context.organizationId, candidateId);
    if (!exists) {
      throw new CandidateCommunicationsError("Kandidaat niet gevonden", "not_found");
    }

    if (input.vacancyId) {
      const vacancyOk = await this.repository.vacancyInOrganization(
        context.organizationId,
        input.vacancyId,
      );
      if (!vacancyOk) {
        throw new CandidateCommunicationsError("Vacature niet gevonden", "not_found");
      }
    }

    if (input.pipelineEntryId && input.vacancyId) {
      const entryOk = await this.repository.pipelineEntryMatches(
        context.organizationId,
        input.pipelineEntryId,
        candidateId,
        input.vacancyId,
      );
      if (!entryOk) {
        throw new CandidateCommunicationsError("Pipeline-koppeling komt niet overeen", "forbidden");
      }
    }

    const recipientEmail =
      input.channel === "email" ? (input.recipientEmail?.trim() ?? null) : null;

    if (input.channel === "email" && recipientEmail) {
      const suppressed = await this.repository.isEmailSuppressed(
        context.organizationId,
        recipientEmail,
      );
      if (suppressed) {
        throw new CandidateCommunicationsError(
          "Dit e-mailadres staat op de suppressielijst (opt-out).",
          "opt_out",
        );
      }
    }

    try {
      const created = await this.repository.create({
        organizationId: context.organizationId,
        candidateId,
        vacancyId: input.vacancyId ?? null,
        pipelineEntryId: input.pipelineEntryId ?? null,
        channel: input.channel,
        subject: input.subject,
        bodyText: input.bodyText,
        recipientEmail,
        createdBy: context.userId,
        idempotencyKey: input.idempotencyKey ?? null,
      });

      await this.repository.appendEvent({
        organizationId: context.organizationId,
        candidateCommunicationId: created.id,
        eventType: "created",
        metadata: { channel: input.channel, toStatus: "concept" },
        createdBy: context.userId,
      });

      return created;
    } catch (error) {
      if (error instanceof CandidateCommunicationsRepositoryError && error.code === "conflict") {
        throw new CandidateCommunicationsError(error.message, "conflict");
      }
      throw error;
    }
  }

  async updateConcept(
    context: AuthenticatedServiceContext,
    candidateId: string,
    communicationId: string,
    patch: { subject?: string; bodyText?: string; recipientEmail?: string | null },
  ): Promise<CandidateCommunication> {
    const existing = await this.requireConceptForCandidate(context, candidateId, communicationId);

    if (patch.recipientEmail && existing.channel === "email") {
      const suppressed = await this.repository.isEmailSuppressed(
        context.organizationId,
        patch.recipientEmail,
      );
      if (suppressed) {
        throw new CandidateCommunicationsError(
          "Dit e-mailadres staat op de suppressielijst (opt-out).",
          "opt_out",
        );
      }
    }

    const updated = await this.repository.update(context.organizationId, communicationId, {
      ...patch,
      approvedBy: context.userId,
      approvedAt: new Date().toISOString(),
    });

    await this.repository.appendEvent({
      organizationId: context.organizationId,
      candidateCommunicationId: communicationId,
      eventType: "updated",
      metadata: { fromStatus: existing.deliveryStatus, toStatus: updated.deliveryStatus },
      createdBy: context.userId,
    });

    return updated;
  }

  async recordManualSent(
    context: AuthenticatedServiceContext,
    candidateId: string,
    communicationId: string,
  ): Promise<CandidateCommunication> {
    const existing = await this.requireConceptForCandidate(context, candidateId, communicationId);

    if (existing.channel === "email" && existing.recipientEmail) {
      const suppressed = await this.repository.isEmailSuppressed(
        context.organizationId,
        existing.recipientEmail,
      );
      if (suppressed) {
        throw new CandidateCommunicationsError(
          "Dit e-mailadres staat op de suppressielijst (opt-out).",
          "opt_out",
        );
      }
    }

    const sentAt = new Date().toISOString();
    const updated = await this.repository.update(context.organizationId, communicationId, {
      deliveryStatus: "manual_sent",
      sentAt,
      approvedBy: context.userId,
      approvedAt: sentAt,
    });

    await this.repository.appendEvent({
      organizationId: context.organizationId,
      candidateCommunicationId: communicationId,
      eventType: "manual_sent_recorded",
      metadata: {
        channel: existing.channel,
        fromStatus: "concept",
        toStatus: "manual_sent",
        reasonCode: "user_confirmed_manual_delivery",
      },
      createdBy: context.userId,
    });

    return updated;
  }

  async linkProviderSent(
    context: AuthenticatedServiceContext,
    candidateId: string,
    communicationId: string,
    outreachMessageId: string,
  ): Promise<CandidateCommunication> {
    const existing = await this.requireForCandidate(context, candidateId, communicationId);

    if (existing.channel !== "email") {
      throw new CandidateCommunicationsError(
        "Provider-koppeling is alleen voor e-mail.",
        "invalid_state",
      );
    }

    const outreach = await this.repository.getOutreachMessageStatus(
      context.organizationId,
      outreachMessageId,
    );
    if (!outreach || outreach.status !== "sent") {
      throw new CandidateCommunicationsError(
        "Outreach-bericht is nog niet daadwerkelijk verzonden (status sent vereist).",
        "invalid_state",
      );
    }

    if (existing.outreachMessageId && existing.outreachMessageId !== outreachMessageId) {
      throw new CandidateCommunicationsError(
        "Er is al een andere provider-berichtkoppeling.",
        "duplicate_provider",
      );
    }

    const sentAt = outreach.sentAt ?? new Date().toISOString();
    const updated = await this.repository.update(context.organizationId, communicationId, {
      deliveryStatus: "provider_sent",
      outreachMessageId,
      sentAt,
    });

    await this.repository.appendEvent({
      organizationId: context.organizationId,
      candidateCommunicationId: communicationId,
      eventType: "provider_linked",
      metadata: {
        channel: "email",
        fromStatus: existing.deliveryStatus,
        toStatus: "provider_sent",
        reasonCode: "outreach_message_sent",
      },
      createdBy: context.userId,
    });

    return updated;
  }

  async cancelConcept(
    context: AuthenticatedServiceContext,
    candidateId: string,
    communicationId: string,
  ): Promise<CandidateCommunication> {
    const existing = await this.requireConceptForCandidate(context, candidateId, communicationId);

    const updated = await this.repository.update(context.organizationId, communicationId, {
      deliveryStatus: "cancelled",
    });

    await this.repository.appendEvent({
      organizationId: context.organizationId,
      candidateCommunicationId: communicationId,
      eventType: "cancelled",
      metadata: { fromStatus: existing.deliveryStatus, toStatus: "cancelled" },
      createdBy: context.userId,
    });

    return updated;
  }

  private async requireForCandidate(
    context: AuthenticatedServiceContext,
    candidateId: string,
    communicationId: string,
  ): Promise<CandidateCommunication> {
    const row = await this.repository.findById(context.organizationId, communicationId);
    if (!row || row.candidateId !== candidateId) {
      throw new CandidateCommunicationsError("Communicatie niet gevonden", "not_found");
    }
    return row;
  }

  private async requireConceptForCandidate(
    context: AuthenticatedServiceContext,
    candidateId: string,
    communicationId: string,
  ): Promise<CandidateCommunication> {
    const row = await this.requireForCandidate(context, candidateId, communicationId);
    if (row.deliveryStatus !== "concept") {
      throw new CandidateCommunicationsError(
        "Alleen concepten kunnen op deze manier worden gewijzigd.",
        "invalid_state",
      );
    }
    return row;
  }
}