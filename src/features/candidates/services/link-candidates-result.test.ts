import { describe, expect, it } from "vitest";

import { httpStatusForLinkCandidatesResult } from "@/features/candidates/services/link-candidates-result";

describe("httpStatusForLinkCandidatesResult (REL-011/012)", () => {
  it("geeft 409 bij uitsluitend bestaande koppelingen", () => {
    expect(
      httpStatusForLinkCandidatesResult({
        linked: 0,
        alreadyLinked: ["a"],
        failed: [],
      }),
    ).toBe(409);
  });

  it("geeft 422 bij uitsluitend failures", () => {
    expect(
      httpStatusForLinkCandidatesResult({
        linked: 0,
        alreadyLinked: [],
        failed: [{ candidateId: "a", reason: "mislukt" }],
      }),
    ).toBe(422);
  });

  it("geeft 201 bij gedeeltelijk succes (linked + alreadyLinked)", () => {
    expect(
      httpStatusForLinkCandidatesResult({
        linked: 2,
        alreadyLinked: ["b"],
        failed: [],
      }),
    ).toBe(201);
  });

  it("geeft 201 bij gedeeltelijk succes (linked + failed)", () => {
    expect(
      httpStatusForLinkCandidatesResult({
        linked: 1,
        alreadyLinked: [],
        failed: [{ candidateId: "c", reason: "niet gevonden" }],
      }),
    ).toBe(201);
  });

  it("geeft 201 bij volledige succesvolle bulk", () => {
    expect(
      httpStatusForLinkCandidatesResult({
        linked: 25,
        alreadyLinked: [],
        failed: [],
      }),
    ).toBe(201);
  });
});