import type { SupabaseClient } from "@supabase/supabase-js";

import type { CandidateContext, CandidateId } from "@/features/candidates/domain";
import { toCandidateId } from "@/features/candidates/domain";
import type { Database } from "@/types/database";

export type MergeCandidatesResult = {
  primaryId: CandidateId;
  mergedIds: CandidateId[];
  pipelineMoved: number;
  proposalsReassigned: number;
};

export async function mergeCandidatesIntoPrimary(
  client: SupabaseClient<Database>,
  context: CandidateContext,
  input: { primaryId: CandidateId; mergeIds: CandidateId[] },
): Promise<MergeCandidatesResult> {
  const mergeIds = input.mergeIds.filter((id) => id !== input.primaryId);
  if (mergeIds.length === 0) {
    throw new Error("Geen kandidaten om samen te voegen.");
  }

  const { data: primary } = await client
    .from("candidates")
    .select("id, notes")
    .eq("organization_id", context.organizationId)
    .eq("id", input.primaryId)
    .maybeSingle();

  if (!primary) throw new Error("Primaire kandidaat niet gevonden.");

  let pipelineMoved = 0;
  let proposalsReassigned = 0;

  for (const mergeId of mergeIds) {
    const { data: pipes } = await client
      .from("pipeline_entries")
      .select("id, vacancy_id, stage, position")
      .eq("organization_id", context.organizationId)
      .eq("candidate_id", mergeId);

    for (const pipe of pipes ?? []) {
      const { data: existing } = await client
        .from("pipeline_entries")
        .select("id")
        .eq("vacancy_id", pipe.vacancy_id as string)
        .eq("candidate_id", input.primaryId)
        .maybeSingle();

      if (existing) continue;

      const { error: moveErr } = await client
        .from("pipeline_entries")
        .update({ candidate_id: input.primaryId } as never)
        .eq("id", pipe.id as string)
        .eq("organization_id", context.organizationId);

      if (!moveErr) pipelineMoved += 1;
    }

    const { data: proposals } = await client
      .from("candidate_discovery_proposals")
      .select("id")
      .eq("organization_id", context.organizationId)
      .eq("saved_candidate_id", mergeId);

    for (const p of proposals ?? []) {
      const { error } = await client
        .from("candidate_discovery_proposals")
        .update({ saved_candidate_id: input.primaryId } as never)
        .eq("id", p.id as string);
      if (!error) proposalsReassigned += 1;
    }

    const mergeNote = `Samengevoegd in kandidaat ${input.primaryId} door ${context.userId} op ${new Date().toISOString()}.`;
    const priorNotes = ((primary as { notes?: string | null }).notes as string | null) ?? "";
    const archiveNotes = `${mergeNote}${priorNotes ? `\n\n${priorNotes}` : ""}`;

    const archivePayload = {
      recruitment_status: "archived" as const,
      notes: archiveNotes.slice(0, 8000),
      updated_at: new Date().toISOString(),
    };
    let archiveResult = await client
      .from("candidates")
      .update(archivePayload as never)
      .eq("organization_id", context.organizationId)
      .eq("id", mergeId);

    if (archiveResult.error?.message?.includes("recruitment_status")) {
      archiveResult = await client
        .from("candidates")
        .update({
          recruitment_status: "rejected",
          notes: `[ARCHIEF na samenvoeging]\n${archivePayload.notes}`.slice(0, 8000),
          updated_at: archivePayload.updated_at,
        } as never)
        .eq("organization_id", context.organizationId)
        .eq("id", mergeId);
    }
    if (archiveResult.error) throw new Error(archiveResult.error.message);
  }

  await client
    .from("candidates")
    .update({
      notes: `${((primary as { notes?: string | null }).notes as string | null) ?? ""}\n\nSamenvoeging: ${mergeIds.join(", ")}`.trim().slice(0, 8000),
      updated_at: new Date().toISOString(),
    } as never)
    .eq("id", input.primaryId);

  return {
    primaryId: input.primaryId,
    mergedIds: mergeIds.map(toCandidateId),
    pipelineMoved,
    proposalsReassigned,
  };
}