import { NextResponse } from "next/server";

import { toCandidateId } from "@/features/candidates/domain";
import { createCandidatesServiceFromClient } from "@/features/candidates/create-candidates-service";
import { getAuthenticatedServiceContext } from "@/lib/api/authenticated-context";
import { bulkUpdateCandidatesBodySchema } from "@/lib/validations/candidates-api";
import { createClient } from "@/lib/supabase/server";

export async function PATCH(request: Request): Promise<NextResponse> {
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

  const parsed = bulkUpdateCandidatesBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Ongeldige invoer" },
      { status: 400 },
    );
  }

  const client = await createClient();
  const service = createCandidatesServiceFromClient(client);
  const candidateIds = parsed.data.candidateIds.map(toCandidateId);

  let updated: number;
  if (parsed.data.vacancyId && parsed.data.pipelineStage) {
    updated = await service.bulkUpdateVacancyPipelineStage(
      context,
      parsed.data.vacancyId,
      candidateIds,
      parsed.data.pipelineStage,
    );
  } else if (parsed.data.recruitmentStatus) {
    updated = await service.bulkUpdateRecruitmentStatus(
      context,
      candidateIds,
      parsed.data.recruitmentStatus,
    );
  } else {
    return NextResponse.json({ error: "Ongeldige bulk-update." }, { status: 400 });
  }

  return NextResponse.json({ updated });
}