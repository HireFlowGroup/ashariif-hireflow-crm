/**
 * Vult CRM-metadata vanuit opgeslagen discovery-proposals — geen betaalde API.
 * SUPABASE_SERVICE_ROLE_KEY=... npx tsx scripts/backfill-crm-candidate-metadata.mts
 */
import { createClient } from "@supabase/supabase-js";

const PROD_URL = process.env.SUPABASE_URL ?? "https://vnfobdwojldjrfpbgvvv.supabase.co";

async function main(): Promise<void> {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY ontbreekt");
  const admin = createClient(PROD_URL, key, { auth: { persistSession: false } });

  const { data: props, error } = await admin
    .from("candidate_discovery_proposals")
    .select(
      "saved_candidate_id, linkedin_url, current_employer, match_tier, match_score, match_rationale, serp_title",
    )
    .eq("approval_status", "saved")
    .not("saved_candidate_id", "is", null);

  if (error) throw error;

  let updated = 0;
  for (const p of props ?? []) {
    const { data: c } = await admin
      .from("candidates")
      .select("linkedin_url, current_employer, sourcing_match_tier, sourcing_match_score, first_name, last_name, candidate_current_role")
      .eq("id", p.saved_candidate_id!)
      .maybeSingle();
    if (!c) continue;

    const patch: Record<string, unknown> = {};
    if (!c.linkedin_url && p.linkedin_url) patch.linkedin_url = p.linkedin_url;
    if (!c.current_employer && p.current_employer) patch.current_employer = p.current_employer;
    if (!c.sourcing_match_tier && p.match_tier) patch.sourcing_match_tier = p.match_tier;
    if (c.sourcing_match_score == null && p.match_score != null) patch.sourcing_match_score = p.match_score;

    if (Object.keys(patch).length === 0) continue;
    const { error: upErr } = await admin.from("candidates").update(patch).eq("id", p.saved_candidate_id!);
    if (!upErr) updated += 1;
  }

  console.log(JSON.stringify({ candidatesUpdated: updated, proposalsScanned: props?.length ?? 0 }, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});