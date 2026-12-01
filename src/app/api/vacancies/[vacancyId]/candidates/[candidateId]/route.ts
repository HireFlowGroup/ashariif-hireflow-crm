import { NextResponse } from "next/server";

import { toCandidateId } from "@/features/candidates/domain";
import { createCandidatesServiceFromClient } from "@/features/candidates/create-candidates-service";
import { getAuthenticatedServiceContext } from "@/lib/api/authenticated-context";
import {
  updateVacancyCandidateBodySchema,
  vacancyCandidateParamsSchema,
} from "@/lib/validations/candidates-api";
import { createClient } from "@/lib/supabase/server";

type RouteParams = { params: Promise<{ vacancyId: string; candidateId: string }> };

export async function PATCH(request: Request, { params }: RouteParams): Promise<NextResponse> {
  const context = await getAuthenticatedServiceContext();
  if (!context) {
    return NextResponse.json({ error: "Niet geautoriseerd" }, { status: 401 });
  }

  const routeParams = await params;
  const parsedParams = vacancyCandidateParamsSchema.safeParse(routeParams);
  if (!parsedParams.success) {
    return NextResponse.json({ error: "Ongeldige parameters" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Ongeldige JSON" }, { status: 400 });
  }

  const parsedBody = updateVacancyCandidateBodySchema.safeParse(body);
  if (!parsedBody.success) {
    return NextResponse.json(
      { error: parsedBody.error.issues[0]?.message ?? "Ongeldige invoer" },
      { status: 400 },
    );
  }

  const client = await createClient();
  const service = createCandidatesServiceFromClient(client);
  const candidateId = toCandidateId(parsedParams.data.candidateId);

  try {
    if (parsedBody.data.pipelineStage) {
      const ok = await service.updateVacancyPipelineStage(
        context,
        parsedParams.data.vacancyId,
        candidateId,
        parsedBody.data.pipelineStage,
      );
      if (!ok) {
        return NextResponse.json(
          { error: "Pipelinestatus kon niet worden bijgewerkt. Controleer de vacature-migratie." },
          { status: 422 },
        );
      }
    }

    if (parsedBody.data.notes !== undefined) {
      await service.updateCandidateCrm(context, candidateId, { notes: parsedBody.data.notes });
    }

    const detail = await service.getCandidateDetail(context, candidateId);
    const vacancy = detail.vacancies.find((v) => v.vacancyId === parsedParams.data.vacancyId) ?? null;

    return NextResponse.json({
      candidateId,
      vacancyId: parsedParams.data.vacancyId,
      pipelineStage: vacancy?.pipelineStage ?? null,
      notes: detail.candidate.notes,
    });
  } catch (error) {
    console.error("[VacancyCandidate] patch failed", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Opslaan mislukt" },
      { status: 500 },
    );
  }
}