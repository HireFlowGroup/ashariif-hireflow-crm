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
    return NextResponse.json({ error: "Ongeldige invoer" }, { status: 400 });
  }

  const client = await createClient();
  const service = createCandidatesServiceFromClient(client);
  const updated = await service.bulkUpdateRecruitmentStatus(
    context,
    parsed.data.candidateIds.map(toCandidateId),
    parsed.data.recruitmentStatus,
  );

  return NextResponse.json({ updated });
}