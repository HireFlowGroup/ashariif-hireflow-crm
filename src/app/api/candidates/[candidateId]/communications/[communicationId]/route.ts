import { NextResponse } from "next/server";

import { CandidateCommunicationsError } from "@/features/candidate-communications/services/candidate-communications.service";
import { createCandidateCommunicationsService } from "@/features/candidate-communications/create-candidate-communications-service";
import { getAuthenticatedServiceContext } from "@/lib/api/authenticated-context";
import {
  candidateCommunicationItemParamsSchema,
  updateCandidateCommunicationBodySchema,
} from "@/lib/validations/candidate-communications-api";

type RouteParams = { params: Promise<{ candidateId: string; communicationId: string }> };

function httpStatusForError(error: CandidateCommunicationsError): number {
  switch (error.code) {
    case "not_found":
      return 404;
    case "forbidden":
      return 403;
    case "conflict":
      return 409;
    case "opt_out":
    case "invalid_state":
    case "duplicate_provider":
      return 422;
    default:
      return 500;
  }
}

export async function GET(_request: Request, { params }: RouteParams): Promise<NextResponse> {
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
    const item = await service.getForCandidate(
      context,
      idParsed.data.candidateId,
      idParsed.data.communicationId,
    );
    return NextResponse.json({ item });
  } catch (error) {
    if (error instanceof CandidateCommunicationsError) {
      return NextResponse.json({ error: error.message }, { status: httpStatusForError(error) });
    }
    return NextResponse.json({ error: "Laden mislukt" }, { status: 500 });
  }
}

export async function PATCH(request: Request, { params }: RouteParams): Promise<NextResponse> {
  const context = await getAuthenticatedServiceContext();
  if (!context) {
    return NextResponse.json({ error: "Niet geautoriseerd" }, { status: 401 });
  }

  const routeParams = await params;
  const idParsed = candidateCommunicationItemParamsSchema.safeParse(routeParams);
  if (!idParsed.success) {
    return NextResponse.json({ error: "Ongeldige parameters" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Ongeldige JSON" }, { status: 400 });
  }

  const parsed = updateCandidateCommunicationBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Ongeldige invoer" },
      { status: 400 },
    );
  }

  try {
    const service = await createCandidateCommunicationsService();
    const item = await service.updateConcept(
      context,
      idParsed.data.candidateId,
      idParsed.data.communicationId,
      parsed.data,
    );
    return NextResponse.json({ item });
  } catch (error) {
    if (error instanceof CandidateCommunicationsError) {
      return NextResponse.json({ error: error.message }, { status: httpStatusForError(error) });
    }
    return NextResponse.json({ error: "Bijwerken mislukt" }, { status: 500 });
  }
}