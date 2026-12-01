import { describe, expect, it, vi } from "vitest";

import { linkExistingCandidateToVacancy } from "@/features/candidates/services/vacancy-pipeline.service";

function createChainableQuery(maybeSingle: () => Promise<{ data: unknown; error: unknown }>) {
  const chain = {
    eq: () => chain,
    maybeSingle,
  };
  return chain;
}

describe("vacancy-pipeline.service (REL-010)", () => {
  it("behandelt 23505 als succes na verify van bestaande rij", async () => {
    let selectCalls = 0;
    const client = {
      from: vi.fn((table: string) => {
        if (table === "pipeline_entries") {
          return {
            select: vi.fn(() =>
              createChainableQuery(async () => {
                selectCalls += 1;
                if (selectCalls === 1) {
                  return { data: null, error: null };
                }
                return { data: { id: "pipe-1" }, error: null };
              }),
            ),
            insert: vi.fn(async () => ({
              error: { code: "23505", message: "duplicate key value" },
            })),
          };
        }
        return { select: vi.fn() };
      }),
    } as unknown as import("@supabase/supabase-js").SupabaseClient;

    const result = await linkExistingCandidateToVacancy(
      client,
      {
        organizationId: "org-1",
        vacancyId: "vac-1",
        candidateId: "cand-1",
      },
      "discovered",
    );
    expect(result.status).toBe("linked");
  });

  it("faalt wanneer 23505 zonder verify-radle", async () => {
    let selectCalls = 0;
    const client = {
      from: vi.fn(() => ({
        select: vi.fn(() =>
          createChainableQuery(async () => {
            selectCalls += 1;
            return { data: null, error: null };
          }),
        ),
        insert: vi.fn(async () => ({
          error: { code: "23505", message: "duplicate key value" },
        })),
      })),
    } as unknown as import("@supabase/supabase-js").SupabaseClient;

    await expect(
      linkExistingCandidateToVacancy(
        client,
        { organizationId: "org-1", vacancyId: "vac-1", candidateId: "cand-1" },
        "discovered",
      ),
    ).rejects.toThrow("Vacaturekoppeling kon niet worden aangemaakt.");
  });

  it("blokkeert dubbele koppeling via already_linked (409-pad)", async () => {
    const client = {
      from: vi.fn(() => ({
        select: vi.fn(() =>
          createChainableQuery(async () => ({ data: { id: "existing" }, error: null })),
        ),
      })),
    } as unknown as import("@supabase/supabase-js").SupabaseClient;

    const result = await linkExistingCandidateToVacancy(
      client,
      { organizationId: "org-1", vacancyId: "vac-1", candidateId: "cand-1" },
      "shortlisted",
    );
    expect(result.status).toBe("already_linked");
  });
});