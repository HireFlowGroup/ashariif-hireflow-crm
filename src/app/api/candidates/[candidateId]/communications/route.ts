import { NextResponse } from "next/server";

import { CandidateCommunicationsError } from "@/features/candidate-communications/services/candidate-communications.service";
import { createCandidateCommunicationsService } from "@/features/candidate-communications/create-candidate-communications-service";
import { getAuthenticatedServiceContext } from "@/lib/api/authenticated-context";
import {
  candidateCommunicationParamsSchema,
  createCandidateCommunicationBodySchema,
} from "@/lib/validations/candidate-communications-api";

type RouteParams = { params: Promise<{ candidateId: string }> };

function httpStatusForError(error: CandidateCommunicationsError): number {
  switch (error.code) {
    case "not_found":
      return 404;
    case "forbidden":
      return 403;
    case "opt_out":
    case "invalid_state":
    case "duplicate_provider":
      return 422;
    case "conflict":
      return 409;
    default:
      return 500;
  }
}

export async function GET(request: Request, { params }: RouteParams): Promise<NextResponse> {
  const context = await getAuthenticatedServiceContext();
  if (!context) {
    return NextResponse.json({ error: "Niet geautoriseerd" }, { status: 401 });
  }

  const routeParams = await params;
  const parsed = candidateCommunicationParamsSchema.safeParse(routeParams);
  if (!parsed.success) {
    return NextResponse.json({ error: "Ongeldige kandidaat" }, { status: 400 });
  }

  const { searchParams } = new URL(request.url);
  const vacancyId = searchParams.get("vacancyId");

  try {
    const service = await createCandidateCommunicationsService();
    const items = await service.listForCandidate(context, parsed.data.candidateId, {
      vacancyId: vacancyId && zOptionalUuid(vacancyId) ? vacancyId : undefined,
    });
    return NextResponse.json({ items });
  } catch (error) {
    if (error instanceof CandidateCommunicationsError) {
      return NextResponse.json({ error: error.message }, { status: httpStatusForError(error) });
    }
    return NextResponse.json({ error: "Laden mislukt" }, { status: 500 });
  }
}

function zOptionalUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export async function POST(request: Request, { params }: RouteParams): Promise<NextResponse> {
  const context = await getAuthenticatedServiceContext();
  if (!context) {
    return NextResponse.json({ error: "Niet geautoriseerd" }, { status: 401 });
  }

  const routeParams = await params;
  const idParsed = candidateCommunicationParamsSchema.safeParse(routeParams);
  if (!idParsed.success) {
    return NextResponse.json({ error: "Ongeldige kandidaat" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Ongeldige JSON" }, { status: 400 });
  }

  const parsed = createCandidateCommunicationBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Ongeldige invoer" },
      { status: 400 },
    );
  }

  try {
    const service = await createCandidateCommunicationsService();
    const item = await service.createConcept(context, idParsed.data.candidateId, parsed.data);
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    if (error instanceof CandidateCommunicationsError) {
      return NextResponse.json({ error: error.message }, { status: httpStatusForError(error) });
    }
    return NextResponse.json({ error: "Opslaan mislukt" }, { status: 500 });
  }
}