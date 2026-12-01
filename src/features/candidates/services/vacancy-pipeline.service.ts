import type { SupabaseClient } from "@supabase/supabase-js";

import {
  type VacancyPipelineStage,
  vacancyPipelineStageForInsert,
} from "@/features/candidates/domain/vacancy-pipeline-stage";
import type { Database } from "@/types/database";

export type LinkVacancyPipelineResult =
  | { status: "linked"; stage: VacancyPipelineStage }
  | { status: "already_linked" };

export async function linkExistingCandidateToVacancy(
  client: SupabaseClient<Database>,
  input: { organizationId: string; vacancyId: string; candidateId: string },
  initialStage: VacancyPipelineStage,
): Promise<LinkVacancyPipelineResult> {
  const { data: existing } = await client
    .from("pipeline_entries")
    .select("id")
    .eq("organization_id", input.organizationId)
    .eq("vacancy_id", input.vacancyId)
    .eq("candidate_id", input.candidateId)
    .maybeSingle();

  if (existing) {
    return { status: "already_linked" };
  }

  const inserted = await insertPipelineStage(client, input, initialStage);
  if (!inserted) {
    throw new Error("Vacaturekoppeling kon niet worden aangemaakt.");
  }

  return { status: "linked", stage: initialStage };
}

export async function ensureVacancyPipelineLink(
  client: SupabaseClient<Database>,
  input: { organizationId: string; vacancyId: string; candidateId: string },
  initialStage: VacancyPipelineStage = "discovered",
): Promise<boolean> {
  const { data: existing } = await client
    .from("pipeline_entries")
    .select("id")
    .eq("organization_id", input.organizationId)
    .eq("vacancy_id", input.vacancyId)
    .eq("candidate_id", input.candidateId)
    .maybeSingle();

  if (existing) return true;

  return insertPipelineStage(client, input, initialStage);
}

export async function setVacancyPipelineStage(
  client: SupabaseClient<Database>,
  input: { organizationId: string; vacancyId: string; candidateId: string },
  stage: VacancyPipelineStage,
): Promise<boolean> {
  const { data: existing } = await client
    .from("pipeline_entries")
    .select("id")
    .eq("organization_id", input.organizationId)
    .eq("vacancy_id", input.vacancyId)
    .eq("candidate_id", input.candidateId)
    .maybeSingle();

  if (!existing) {
    return insertPipelineStage(client, input, stage);
  }

  const now = new Date().toISOString();
  const dbStages = [...new Set([stage, vacancyPipelineStageForInsert(stage)])];

  for (const dbStage of dbStages) {
    const { error } = await client
      .from("pipeline_entries")
      .update({ stage: dbStage, updated_at: now } as never)
      .eq("id", existing.id as string)
      .eq("organization_id", input.organizationId);

    if (!error) return true;
    if (!isCheckConstraintViolation(error)) return false;
  }

  return false;
}

async function pipelineEntryExists(
  client: SupabaseClient<Database>,
  input: { organizationId: string; vacancyId: string; candidateId: string },
): Promise<boolean> {
  const { data, error } = await client
    .from("pipeline_entries")
    .select("id")
    .eq("organization_id", input.organizationId)
    .eq("vacancy_id", input.vacancyId)
    .eq("candidate_id", input.candidateId)
    .maybeSingle();

  return !error && data != null;
}

async function insertPipelineStage(
  client: SupabaseClient<Database>,
  input: { organizationId: string; vacancyId: string; candidateId: string },
  stage: VacancyPipelineStage,
): Promise<boolean> {
  const dbStages = [...new Set([stage, vacancyPipelineStageForInsert(stage)])];

  for (const dbStage of dbStages) {
    const row = {
      organization_id: input.organizationId,
      vacancy_id: input.vacancyId,
      candidate_id: input.candidateId,
      stage: dbStage,
      position: 0,
    };

    const { error } = await client
      .from("pipeline_entries")
      .insert(row as Database["public"]["Tables"]["pipeline_entries"]["Insert"]);
    if (!error) {
      return true;
    }
    if (error.code === "23505") {
      const verified = await pipelineEntryExists(client, input);
      if (verified) return true;
      return false;
    }
    if (!isCheckConstraintViolation(error)) return false;
  }

  return false;
}

function isCheckConstraintViolation(error: { code?: string; message?: string }): boolean {
  if (error.code === "23514") return true;
  const msg = error.message?.toLowerCase() ?? "";
  return msg.includes("check constraint") || msg.includes("pipeline_entries_stage_check");
}