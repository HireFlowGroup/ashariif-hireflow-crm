import { NextResponse } from "next/server";

import { toCandidateId } from "@/features/candidates/domain";
import { getAuthenticatedServiceContext } from "@/lib/api/authenticated-context";
import { mergeCandidatesIntoPrimary } from "@/features/candidates/services/candidate-merge.service";
import { mergeCandidatesBodySchema } from "@/lib/validations/candidates-api";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request): Promise<NextResponse> {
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

  const parsed = mergeCandidatesBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Ongeldige invoer" }, { status: 400 });
  }

  const client = await createClient();
  try {
    const result = await mergeCandidatesIntoPrimary(client, context, {
      primaryId: toCandidateId(parsed.data.primaryId),
      mergeIds: parsed.data.mergeIds.map(toCandidateId),
    });
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Samenvoegen mislukt";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}