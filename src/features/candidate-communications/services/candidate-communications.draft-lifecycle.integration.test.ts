import { describe, expect, it, vi } from "vitest";

import type { CandidateCommunication } from "@/features/candidate-communications/domain/types";
import type { CandidateCommunicationsRepository } from "@/features/candidate-communications/repositories/candidate-communications.repository";
import {
  CandidateCommunicationsError,
  CandidateCommunicationsService,
} from "@/features/candidate-communications/services/candidate-communications.service";

const orgA = { userId: "user-a", organizationId: "org-a" };

function baseCommunication(overrides: Partial<CandidateCommunication> = {}): CandidateCommunication {
  return {
    id: "comm-1",
    organizationId: "org-a",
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
    createdBy: "user-a",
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

describe("candidate communications draft lifecycle (integration)", () => {
  it("loads communication for tenant-owned candidate", async () => {
    const row = baseCommunication();
    const repository = createMockRepository({
      findById: vi.fn().mockResolvedValue(row),
    });
    const service = new CandidateCommunicationsService(repository);

    const loaded = await service.getForCandidate(orgA, "cand-1", "comm-1");
    expect(loaded.id).toBe("comm-1");
    expect(repository.findById).toHaveBeenCalledWith("org-a", "comm-1");
  });

  it("returns not_found when communication belongs to another candidate (cross-leak)", async () => {
    const repository = createMockRepository({
      findById: vi.fn().mockResolvedValue(baseCommunication({ candidateId: "other-cand" })),
    });
    const service = new CandidateCommunicationsService(repository);

    await expect(service.getForCandidate(orgA, "cand-1", "comm-1")).rejects.toMatchObject({
      code: "not_found",
    });
  });

  it("returns not_found when organization has no row (cross-tenant)", async () => {
    const repository = createMockRepository({
      findById: vi.fn().mockResolvedValue(null),
    });
    const service = new CandidateCommunicationsService(repository);

    await expect(service.getForCandidate(orgA, "cand-1", "comm-1")).rejects.toMatchObject({
      code: "not_found",
    });
  });

  it("updates concept and rejects sent rows", async () => {
    const repository = createMockRepository({
      findById: vi
        .fn()
        .mockResolvedValueOnce(baseCommunication())
        .mockResolvedValueOnce(baseCommunication({ deliveryStatus: "manual_sent" })),
      update: vi
        .fn()
        .mockResolvedValue(baseCommunication({ subject: "Nieuw", bodyText: "Body" })),
    });
    const service = new CandidateCommunicationsService(repository);

    await service.updateConcept(orgA, "cand-1", "comm-1", { subject: "Nieuw" });
    await expect(
      service.updateConcept(orgA, "cand-1", "comm-1", { subject: "Later" }),
    ).rejects.toBeInstanceOf(CandidateCommunicationsError);
  });
});