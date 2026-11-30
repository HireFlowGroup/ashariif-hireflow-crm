import { NextResponse } from "next/server";

import { createCandidatesServiceFromClient } from "@/features/candidates/create-candidates-service";
import { getAuthenticatedServiceContext } from "@/lib/api/authenticated-context";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";

type RouteParams = { params: Promise<{ vacancyId: string }> };

const paramsSchema = z.object({ vacancyId: z.string().uuid() });

export async function GET(_request: Request, { params }: RouteParams): Promise<NextResponse> {
  const context = await getAuthenticatedServiceContext();
  if (!context) {
    return NextResponse.json({ error: "Niet geautoriseerd" }, { status: 401 });
  }

  const routeParams = await params;
  const parsed = paramsSchema.safeParse(routeParams);
  if (!parsed.success) {
    return NextResponse.json({ error: "Ongeldige vacature" }, { status: 400 });
  }

  const client = await createClient();
  const service = createCandidatesServiceFromClient(client);
  const result = await service.listCrmCandidates(context, {
    vacancyId: parsed.data.vacancyId,
    limit: 200,
  });

  return NextResponse.json(result);
}