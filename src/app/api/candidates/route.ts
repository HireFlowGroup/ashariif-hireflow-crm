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