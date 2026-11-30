import { createClient } from "@supabase/supabase-js";

const PROD_URL = "https://vnfobdwojldjrfpbgvvv.supabase.co";
const VACANCY_ID = "c2c75ff8-d06b-482d-a796-230ea55855c5";

async function main(): Promise<void> {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY ontbreekt");
  const admin = createClient(PROD_URL, key, { auth: { persistSession: false } });

  const { data: pipeline, error: pe } = await admin
    .from("pipeline_entries")
    .select("candidate_id, candidates(first_name, last_name, source, linkedin_url)")
    .eq("vacancy_id", VACANCY_ID);

  const { data: savedProposals } = await admin
    .from("candidate_discovery_proposals")
    .select("id, saved_candidate_id, approval_status")
    .eq("vacancy_id", VACANCY_ID)
    .eq("approval_status", "saved");

  const { count: candidateCount } = await admin
    .from("candidates")
    .select("id", { count: "exact", head: true })
    .ilike("source", "linkedin_xray%");

  console.log(
    JSON.stringify(
      {
        vacancyId: VACANCY_ID,
        pipelineLinks: pipeline?.length ?? 0,
        pipelineError: pe?.message ?? null,
        savedProposals: savedProposals?.length ?? 0,
        sourcingCandidatesTotal: candidateCount ?? 0,
        pipelineSample: pipeline?.slice(0, 5),
        proposalSample: savedProposals?.slice(0, 5),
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