import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedServiceContext } from "@/lib/api/authenticated-context";
import { outreachStudioGenerateBodySchema } from "@/lib/validations/outreach-studio-api";
import {
  loadOutreachStudioContext,
  OutreachStudioContextError,
} from "@/features/outreach-studio/services/outreach-studio-context.service";
import { generateOutreachStudioMessage } from "@/features/outreach-studio/services/outreach-studio-generator.service";
import {
  assertOutreachStudioDedupe,
  assertOutreachStudioRateLimit,
  OutreachStudioRateLimitError,
} from "@/features/outreach-studio/services/outreach-studio-rate-limit.service";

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

  const parsed = outreachStudioGenerateBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Ongeldige invoer" },
      { status: 400 },
    );
  }

  try {
    assertOutreachStudioRateLimit(context.userId);
    const fingerprint = [
      context.userId,
      parsed.data.candidateId,
      parsed.data.vacancyId,
      parsed.data.channel,
      parsed.data.locale,
      parsed.data.tone,
    ].join(":");
    assertOutreachStudioDedupe(fingerprint);

    const client = await createClient();
    const studioContext = await loadOutreachStudioContext(
      context,
      client,
      parsed.data.candidateId,
      parsed.data.vacancyId,
    );

    const result = generateOutreachStudioMessage(studioContext, parsed.data);
    return NextResponse.json({ result, deliveryMode: "concept" });
  } catch (error) {
    if (error instanceof OutreachStudioRateLimitError) {
      return NextResponse.json({ error: error.message }, { status: 429 });
    }
    if (error instanceof OutreachStudioContextError) {
      return NextResponse.json({ error: error.message }, { status: error.code === "not_found" ? 404 : 403 });
    }
    return NextResponse.json({ error: "Genereren mislukt" }, { status: 500 });
  }
}