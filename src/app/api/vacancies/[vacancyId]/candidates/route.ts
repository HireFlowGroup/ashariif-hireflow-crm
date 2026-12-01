import { NextResponse } from "next/server";

import { toCandidateId } from "@/features/candidates/domain";
import { createCandidatesServiceFromClient } from "@/features/candidates/create-candidates-service";
import { CandidatesRepositoryError, CandidatesServiceError } from "@/features/candidates/repositories/errors";
import { getAuthenticatedServiceContext } from "@/lib/api/authenticated-context";
import {
  linkCandidatesToVacancyBodySchema,
  vacancyIdParamsSchema,
} from "@/lib/validations/candidates-api";
import { httpStatusForLinkCandidatesResult } from "@/features/candidates/services/link-candidates-result";
import { createClient } from "@/lib/supabase/server";

type RouteParams = { params: Promise<{ vacancyId: string }> };

export async function POST(request: Request, { params }: RouteParams): Promise<NextResponse> {
  const context = await getAuthenticatedServiceContext();
  if (!context) {
    return NextResponse.json({ error: "Niet geautoriseerd" }, { status: 401 });
  }

  const routeParams = await params;
  const parsedParams = vacancyIdParamsSchema.safeParse(routeParams);
  if (!parsedParams.success) {
    return NextResponse.json({ error: "Ongeldige vacature" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Ongeldige JSON" }, { status: 400 });
  }

  const parsedBody = linkCandidatesToVacancyBodySchema.safeParse(body);
  if (!parsedBody.success) {
    return NextResponse.json(
      { error: parsedBody.error.issues[0]?.message ?? "Ongeldige invoer" },
      { status: 400 },
    );
  }

  const client = await createClient();
  const service = createCandidatesServiceFromClient(client);

  try {
    const result = await service.linkCandidatesToVacancy(
      context,
      parsedParams.data.vacancyId,
      parsedBody.data.candidateIds.map(toCandidateId),
      parsedBody.data.pipelineStage,
    );

    const status = httpStatusForLinkCandidatesResult({
      linked: result.linked,
      alreadyLinked: result.alreadyLinked,
      failed: result.failed.map((row) => ({
        candidateId: row.candidateId,
        reason: row.reason,
      })),
    });

    return NextResponse.json(
      {
        vacancyId: parsedParams.data.vacancyId,
        linked: result.linked,
        alreadyLinked: result.alreadyLinked,
        failed: result.failed,
        pipelineStage: parsedBody.data.pipelineStage,
      },
      { status },
    );
  } catch (error) {
    if (error instanceof CandidatesServiceError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof CandidatesRepositoryError) {
      const status = error.message.includes("niet gevonden") ? 404 : 400;
      return NextResponse.json({ error: error.message }, { status });
    }
    const message = error instanceof Error ? error.message : "Koppelen mislukt";
    console.error("[VacancyCandidates] link failed", error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}