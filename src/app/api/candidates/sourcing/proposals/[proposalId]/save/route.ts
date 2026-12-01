import { NextResponse } from "next/server";

import { saveCandidateDiscoveryProposal } from "@/features/candidate-discovery/services/candidate-proposal-save.service";
import { getAuthenticatedServiceContext } from "@/lib/api/authenticated-context";
import {
  candidateSourcingSaveBodySchema,
  proposalIdParamsSchema,
} from "@/lib/validations/candidate-sourcing-api";

type RouteParams = { params: Promise<{ proposalId: string }> };

export async function POST(request: Request, { params }: RouteParams): Promise<NextResponse> {
  const context = await getAuthenticatedServiceContext();
  if (!context) {
    return NextResponse.json({ error: "Niet geautoriseerd" }, { status: 401 });
  }

  const routeParams = await params;
  const parsed = proposalIdParamsSchema.safeParse(routeParams);
  if (!parsed.success) {
    return NextResponse.json({ error: "Ongeldig voorstel" }, { status: 400 });
  }

  let options: { addToShortlist?: boolean } = {};
  try {
    const body = await request.json();
    const parsedBody = candidateSourcingSaveBodySchema.safeParse(body);
    if (parsedBody.success) {
      options = parsedBody.data;
    }
  } catch {
    /* leeg lichaam: alleen opslaan in CRM */
  }

  try {
    const result = await saveCandidateDiscoveryProposal(context, parsed.data.proposalId, options);
    return NextResponse.json(result);
  } catch (error) {
    console.error("[CandidateSourcing] save failed", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Opslaan mislukt" },
      { status: 500 },
    );
  }
}