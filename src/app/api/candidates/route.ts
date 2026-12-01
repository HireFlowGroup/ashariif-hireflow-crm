import { NextResponse } from "next/server";

import { createCandidatesServiceFromClient } from "@/features/candidates/create-candidates-service";
import { getAuthenticatedServiceContext } from "@/lib/api/authenticated-context";
import { listCandidatesQuerySchema } from "@/lib/validations/candidates-api";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request): Promise<NextResponse> {
  const context = await getAuthenticatedServiceContext();
  if (!context) {
    return NextResponse.json({ error: "Niet geautoriseerd" }, { status: 401 });
  }

  const url = new URL(request.url);
  const parsed = listCandidatesQuerySchema.safeParse({
    vacancyId: url.searchParams.get("vacancyId") ?? undefined,
    savedOnly: url.searchParams.get("savedOnly") ?? undefined,
    limit: url.searchParams.get("limit") ?? undefined,
    offset: url.searchParams.get("offset") ?? undefined,
    search: url.searchParams.get("search") ?? undefined,
    location: url.searchParams.get("location") ?? undefined,
    recruitmentStatus: url.searchParams.get("recruitmentStatus") ?? undefined,
    matchTier: url.searchParams.get("matchTier") ?? undefined,
    minMatchScore: url.searchParams.get("minMatchScore") ?? undefined,
    sort: url.searchParams.get("sort") ?? undefined,
    shortlistOnly: url.searchParams.get("shortlistOnly") ?? undefined,
    hideUnverifiedNames: url.searchParams.get("hideUnverifiedNames") ?? undefined,
    pipelineStage: url.searchParams.get("pipelineStage") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json({ error: "Ongeldige query" }, { status: 400 });
  }

  const client = await createClient();
  const service = createCandidatesServiceFromClient(client);
  const result = await service.listCrmCandidates(context, {
    ...parsed.data,
    savedOnly: parsed.data.savedOnly ?? !parsed.data.vacancyId,
  });

  return NextResponse.json(result);
}