import { NextResponse } from "next/server";

import { CandidateCommunicationsError } from "@/features/candidate-communications/services/candidate-communications.service";
import { createCandidateCommunicationsService } from "@/features/candidate-communications/create-candidate-communications-service";
import { getAuthenticatedServiceContext } from "@/lib/api/authenticated-context";
import { vacancyCandidateCommunicationParamsSchema } from "@/lib/validations/candidate-communications-api";

type RouteParams = { params: Promise<{ vacancyId: string; candidateId: string }> };

export async function GET(_request: Request, { params }: RouteParams): Promise<NextResponse> {
  const context = await getAuthenticatedServiceContext();
  if (!context) {
    return NextResponse.json({ error: "Niet geautoriseerd" }, { status: 401 });
  }

  const routeParams = await params;
  const parsed = vacancyCandidateCommunicationParamsSchema.safeParse(routeParams);
  if (!parsed.success) {
    return NextResponse.json({ error: "Ongeldige parameters" }, { status: 400 });
  }

  try {
    const service = await createCandidateCommunicationsService();
    const items = await service.listForCandidate(context, parsed.data.candidateId, {
      vacancyId: parsed.data.vacancyId,
    });
    return NextResponse.json({ items, vacancyId: parsed.data.vacancyId });
  } catch (error) {
    if (error instanceof CandidateCommunicationsError) {
      return NextResponse.json({ error: error.message }, { status: error.code === "not_found" ? 404 : 500 });
    }
    return NextResponse.json({ error: "Laden mislukt" }, { status: 500 });
  }
}