import { describe, expect, it, vi } from "vitest";

import type { CandidateCommunication } from "@/features/candidate-communications/domain/types";
import type { CandidateCommunicationsRepository } from "@/features/candidate-communications/repositories/candidate-communications.repository";
import {
  CandidateCommunicationsError,
  CandidateCommunicationsService,
} from "@/features/candidate-communications/services/candidate-communications.service";

const context = { userId: "user-1", organizationId: "org-1" };

function baseCommunication(overrides: Partial<CandidateCommunication> = {}): CandidateCommunication {
  return {
    id: "comm-1",
    organizationId: "org-1",
    candidateId: "cand-1",
    vacancyId: "vac-1",
    pipelineEntryId: null,
    channel: "linkedin_manual",
    deliveryStatus: "concept",
    subject: "Hallo",
    bodyText: "Tekst",
    recipientEmail: null,
    outreachMessageId: null,
    failureCode: null,
    idempotencyKey: null,
    createdBy: "user-1",
    approvedBy: null,
    approvedAt: null,
    sentAt: null,
    failedAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

function createMockRepository(
  overrides: Partial<CandidateCommunicationsRepository> = {},
): CandidateCommunicationsRepository {
  return {
    findById: vi.fn(),
    listByCandidate: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    isEmailSuppressed: vi.fn().mockResolvedValue(false),
    candidateInOrganization: vi.fn().mockResolvedValue(true),
    vacancyInOrganization: vi.fn().mockResolvedValue(true),
    pipelineEntryMatches: vi.fn().mockResolvedValue(true),
    getOutreachMessageStatus: vi.fn(),
    appendEvent: vi.fn().mockResolvedValue(undefined),
    markManualSent: vi.fn(),
    linkProviderSent: vi.fn(),
    cancelConcept: vi.fn(),
    ...overrides,
  };
}

describe("CandidateCommunicationsService", () => {
  it("creates a concept and records audit event", async () => {
    const created = baseCommunication();
    const repository = createMockRepository({
      create: vi.fn().mockResolvedValue(created),
    });
    const service = new CandidateCommunicationsService(repository);

    const result = await service.createConcept(context, "cand-1", {
      channel: "linkedin_manual",
      vacancyId: "vac-1",
      subject: "Hallo",
      bodyText: "Tekst",
    });

    expect(result.deliveryStatus).toBe("concept");
    expect(repository.appendEvent).toHaveBeenCalledWith(
      expect.objectContaining({ eventType: "created", candidateCommunicationId: "comm-1" }),
    );
  });

  it("blocks email concept when address is suppressed", async () => {
    const repository = createMockRepository({
      isEmailSuppressed: vi.fn().mockResolvedValue(true),
    });
    const service = new CandidateCommunicationsService(repository);

    await expect(
      service.createConcept(context, "cand-1", {
        channel: "email",
        subject: "Test",
        bodyText: "Body",
        recipientEmail: "blocked@example.com",
      }),
    ).rejects.toMatchObject({ code: "opt_out" });
  });

  it("getForCandidate hides wrong-candidate rows", async () => {
    const repository = createMockRepository({
      findById: vi.fn().mockResolvedValue(baseCommunication({ candidateId: "other" })),
    });
    const service = new CandidateCommunicationsService(repository);

    await expect(service.getForCandidate(context, "cand-1", "comm-1")).rejects.toMatchObject({
      code: "not_found",
    });
  });

  it("records manual send only from concept", async () => {
    const repository = createMockRepository({
      findById: vi.fn().mockResolvedValue(baseCommunication()),
      markManualSent: vi
        .fn()
        .mockResolvedValue(baseCommunication({ deliveryStatus: "manual_sent", sentAt: "2026-12-01T10:00:00.000Z" })),
    });
    const service = new CandidateCommunicationsService(repository);

    const result = await service.recordManualSent(context, "cand-1", "comm-1");
    expect(result.deliveryStatus).toBe("manual_sent");
    expect(repository.markManualSent).toHaveBeenCalledWith("comm-1");
  });

  it("rejects provider link when outreach message is not sent", async () => {
    const repository = createMockRepository({
      findById: vi.fn().mockResolvedValue(baseCommunication({ channel: "email" })),
      getOutreachMessageStatus: vi.fn().mockResolvedValue({ status: "draft", sentAt: null }),
    });
    const service = new CandidateCommunicationsService(repository);

    await expect(
      service.linkProviderSent(context, "cand-1", "comm-1", "out-1"),
    ).rejects.toMatchObject({ code: "invalid_state" });
  });

  it("links provider only when outreach status is sent", async () => {
    const sentAt = "2026-12-01T10:00:00.000Z";
    const repository = createMockRepository({
      findById: vi.fn().mockResolvedValue(baseCommunication({ channel: "email" })),
      getOutreachMessageStatus: vi.fn().mockResolvedValue({ status: "sent", sentAt }),
      linkProviderSent: vi.fn().mockResolvedValue(
        baseCommunication({
          channel: "email",
          deliveryStatus: "provider_sent",
          outreachMessageId: "out-1",
          sentAt,
        }),
      ),
    });
    const service = new CandidateCommunicationsService(repository);

    const result = await service.linkProviderSent(context, "cand-1", "comm-1", "out-1");
    expect(result.deliveryStatus).toBe("provider_sent");
    expect(result.outreachMessageId).toBe("out-1");
    expect(repository.linkProviderSent).toHaveBeenCalledWith("comm-1", "out-1");
  });
});