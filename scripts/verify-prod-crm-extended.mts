import { createClient } from "@supabase/supabase-js";

const PROD_URL = "https://vnfobdwojldjrfpbgvvv.supabase.co";
const VACANCY_ID = "c2c75ff8-d06b-482d-a796-230ea55855c5";

async function main(): Promise<void> {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY ontbreekt");
  const admin = createClient(PROD_URL, key, { auth: { persistSession: false } });

  const schemaProbe = await admin
    .from("candidates")
    .select(
      "id, recruitment_status, notes, sourcing_match_tier, sourcing_match_score, linkedin_url, current_employer",
    )
    .ilike("source", "linkedin_xray%")
    .limit(1);

  const { data: allProposals, count: proposalTotal } = await admin
    .from("candidate_discovery_proposals")
    .select("id, approval_status, saved_candidate_id, rank, match_tier", { count: "exact" })
    .eq("vacancy_id", VACANCY_ID)
    .order("rank", { ascending: true });

  const byApproval: Record<string, number> = {};
  for (const p of allProposals ?? []) {
    const k = p.approval_status ?? "unknown";
    byApproval[k] = (byApproval[k] ?? 0) + 1;
  }

  const savedWithoutCandidate = (allProposals ?? []).filter(
    (p) => p.approval_status === "saved" && !p.saved_candidate_id,
  );

  const { data: pipelines } = await admin
    .from("pipeline_entries")
    .select("id, candidate_id, vacancy_id, stage, created_at, organization_id")
    .eq("vacancy_id", VACANCY_ID);

  const dupKey = new Map<string, typeof pipelines>();
  for (const row of pipelines ?? []) {
    const key = `${row.candidate_id}::${row.vacancy_id}`;
    const list = dupKey.get(key) ?? [];
    list.push(row);
    dupKey.set(key, list);
  }
  const duplicateGroups = [...dupKey.entries()]
    .filter(([, rows]) => rows.length > 1)
    .map(([key, rows]) => ({
      candidateVacancy: key,
      count: rows.length,
      pipelineEntryIds: rows.map((r) => r.id),
      stages: rows.map((r) => r.stage),
      createdAt: rows.map((r) => r.created_at),
    }));

  const uniqueCandidateIds = new Set((pipelines ?? []).map((p) => p.candidate_id));

  const { data: savedCandidates } = await admin
    .from("candidates")
    .select("id, first_name, last_name, recruitment_status, notes, sourcing_match_tier, linkedin_url")
    .ilike("source", "linkedin_xray%")
    .order("updated_at", { ascending: false });

  const sampleId = savedCandidates?.[0]?.id;
  let crmUpdateRoundtrip: { ok: boolean; detail: string } = { ok: false, detail: "no candidate" };
  if (sampleId) {
    const marker = `crm-verify-${Date.now()}`;
    const priorNotes = savedCandidates![0]!.notes;
    const { error: upErr } = await admin
      .from("candidates")
      .update({ notes: marker, recruitment_status: "to_review" })
      .eq("id", sampleId);
    if (upErr) {
      crmUpdateRoundtrip = { ok: false, detail: upErr.message };
    } else {
      const { data: reread } = await admin
        .from("candidates")
        .select("notes, recruitment_status")
        .eq("id", sampleId)
        .maybeSingle();
      const persisted =
        reread?.notes === marker && reread?.recruitment_status === "to_review";
      await admin.from("candidates").update({
        notes: priorNotes,
        recruitment_status: savedCandidates![0]!.recruitment_status ?? "new",
      }).eq("id", sampleId);
      crmUpdateRoundtrip = {
        ok: persisted,
        detail: persisted ? "notes + recruitment_status persisted" : JSON.stringify(reread),
      };
    }
  }

  console.log(
    JSON.stringify(
      {
        schemaProbe: {
          error: schemaProbe.error?.message ?? null,
          sample: schemaProbe.data?.[0] ?? null,
        },
        vacancyId: VACANCY_ID,
        proposals: {
          total: proposalTotal ?? allProposals?.length ?? 0,
          byApprovalStatus: byApproval,
          savedWithoutCandidateId: savedWithoutCandidate.length,
        },
        crmSavedCandidates: savedCandidates?.length ?? 0,
        pipeline: {
          rowCount: pipelines?.length ?? 0,
          uniqueCandidatesLinked: uniqueCandidateIds.size,
          duplicateGroups: duplicateGroups.length,
          duplicateDetails: duplicateGroups.slice(0, 10),
        },
        crmUpdateRoundtrip,
        savedCandidatesSample: savedCandidates?.slice(0, 5),
      },
      null,
      2,
    ),
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});