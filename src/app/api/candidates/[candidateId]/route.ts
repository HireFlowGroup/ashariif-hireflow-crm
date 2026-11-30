import { NextResponse } from "next/server";

import { toCandidateId } from "@/features/candidates/domain";
import { createCandidatesServiceFromClient } from "@/features/candidates/create-candidates-service";
import { getAuthenticatedServiceContext } from "@/lib/api/authenticated-context";
import { candidateIdParamsSchema, updateCandidateBodySchema } from "@/lib/validations/candidates-api";
import { createClient } from "@/lib/supabase/server";

type RouteParams = { params: Promise<{ candidateId: string }> };

export async function GET(_request: Request, { params }: RouteParams): Promise<NextResponse> {
  const context = await getAuthenticatedServiceContext();
  if (!context) {
    return NextResponse.json({ error: "Niet geautoriseerd" }, { status: 401 });
  }

  const routeParams = await params;
  const parsed = candidateIdParamsSchema.safeParse(routeParams);
  if (!parsed.success) {
    return NextResponse.json({ error: "Ongeldige kandidaat" }, { status: 400 });
  }

  const client = await createClient();
  const service = createCandidatesServiceFromClient(client);

  try {
    const detail = await service.getCandidateDetail(context, toCandidateId(parsed.data.candidateId));
    return NextResponse.json(detail);
  } catch {
    return NextResponse.json({ error: "Kandidaat niet gevonden" }, { status: 404 });
  }
}

export async function PATCH(request: Request, { params }: RouteParams): Promise<NextResponse> {
  const context = await getAuthenticatedServiceContext();
  if (!context) {
    return NextResponse.json({ error: "Niet geautoriseerd" }, { status: 401 });
  }

  const routeParams = await params;
  const idParsed = candidateIdParamsSchema.safeParse(routeParams);
  if (!idParsed.success) {
    return NextResponse.json({ error: "Ongeldige kandidaat" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Ongeldige JSON" }, { status: 400 });
  }

  const parsed = updateCandidateBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Ongeldige invoer" }, { status: 400 });
  }

  const client = await createClient();
  const service = createCandidatesServiceFromClient(client);
  const candidate = await service.updateCandidateCrm(context, toCandidateId(idParsed.data.candidateId), parsed.data);
  return NextResponse.json({ candidate });
}