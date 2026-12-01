import { NextResponse } from "next/server";

import { saveCandidateDiscoveryProposalsBulk } from "@/features/candidate-discovery/services/candidate-proposal-bulk-save.service";
import { getAuthenticatedServiceContext } from "@/lib/api/authenticated-context";
import { candidateSourcingBulkSaveBodySchema } from "@/lib/validations/candidate-sourcing-api";

export async function POST(request: Request): Promise<NextResponse> {
  const context = await getAuthenticatedServiceContext();
  if (!context) {
    return NextResponse.json({ error: "Niet geautoriseerd" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Ongeldige JSON" }, { status: 400 });
  }

  const parsed = candidateSourcingBulkSaveBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Ongeldige invoer" },
      { status: 400 },
    );
  }

  const result = await saveCandidateDiscoveryProposalsBulk(context, parsed.data.proposalIds, {
    addToShortlist: parsed.data.addToShortlist,
  });
  return NextResponse.json(result, { status: result.failed.length > 0 && result.saved.length === 0 ? 422 : 200 });
}