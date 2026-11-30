import { NextResponse } from "next/server";

import { createCandidatesServiceFromClient } from "@/features/candidates/create-candidates-service";
import { getAuthenticatedServiceContext } from "@/lib/api/authenticated-context";
import { createClient } from "@/lib/supabase/server";

export async function GET(): Promise<NextResponse> {
  const context = await getAuthenticatedServiceContext();
  if (!context) {
    return NextResponse.json({ error: "Niet geautoriseerd" }, { status: 401 });
  }

  const client = await createClient();
  const service = createCandidatesServiceFromClient(client);
  const groups = await service.listCrmDuplicateGroups(context);

  return NextResponse.json({ groups });
}