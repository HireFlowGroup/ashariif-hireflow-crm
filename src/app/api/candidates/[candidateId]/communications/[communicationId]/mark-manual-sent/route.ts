import { NextResponse } from "next/server";

import { CandidateCommunicationsError } from "@/features/candidate-communications/services/candidate-communications.service";
import { createCandidateCommunicationsService } from "@/features/candidate-communications/create-candidate-communications-service";
import { getAuthenticatedServiceContext } from "@/lib/api/authenticated-context";
import { candidateCommunicationItemParamsSchema } from "@/lib/validations/candidate-communications-api";

type RouteParams = { params: Promise<{ candidateId: string; communicationId: string }> };

export async function POST(_request: Request, { params }: RouteParams): Promise<NextResponse> {
  const context = await getAuthenticatedServiceContext();
  if (!context) {
    return NextResponse.json({ error: "Niet geautoriseerd" }, { status: 401 });
  }

  const routeParams = await params;
  const idParsed = candidateCommunicationItemParamsSchema.safeParse(routeParams);
  if (!idParsed.success) {
    return NextResponse.json({ error: "Ongeldige parameters" }, { status: 400 });
  }

  try {
    const service = await createCandidateCommunicationsService();
    const item = await service.recordManualSent(
      context,
      idParsed.data.candidateId,
      idParsed.data.communicationId,
    );
    return NextResponse.json({ item });
  } catch (error) {
    if (error instanceof CandidateCommunicationsError) {
      const status = error.code === "not_found" ? 404 : 422;
      return NextResponse.json({ error: error.message }, { status });
    }
    return NextResponse.json({ error: "Registratie mislukt" }, { status: 500 });
  }
}