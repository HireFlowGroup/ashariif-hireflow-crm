/**
 * Her-rank een bestaande discovery-run vanuit serp_item_cache — geen betaalde API.
 * Usage: SUPABASE_SERVICE_ROLE_KEY=... npx tsx scripts/rerun-discovery-from-cache.mts <runId>
 */
import { createClient } from "@supabase/supabase-js";

const PROD_URL = "https://vnfobdwojldjrfpbgvvv.supabase.co";
const runId = process.argv[2] ?? "7004bd1e-26ae-47bb-b1bb-5c0c5c5990e4";

async function main(): Promise<void> {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY ontbreekt");
  const admin = createClient(PROD_URL, key, { auth: { persistSession: false } });

  const { data: run, error } = await admin
    .from("candidate_discovery_runs")
    .select("id, organization_id, vacancy_id, query_plan, serp_item_cache")
    .eq("id", runId)
    .maybeSingle();

  if (error || !run) throw new Error(error?.message ?? "Run niet gevonden");

  const cache = (run as { serp_item_cache?: unknown }).serp_item_cache;
  const items = Array.isArray(cache) ? cache : [];
  if (items.length === 0) {
    console.log(
      JSON.stringify(
        {
          runId,
          status: "no_cache",
          message:
            "Geen serp_item_cache op deze run. Alleen runs na tier/caching-release kunnen gratis worden herbeoordeeld.",
        },
        null,
        2,
      ),
    );
    return;
  }

  const { mapVacancyRowToDomain } = await import(
    "../src/features/vacancies/repositories/vacancy.mapper.ts"
  );
  const { rankCandidateDiscoveryResults } = await import(
    "../src/features/candidate-discovery/services/candidate-discovery-rank.service.ts"
  );

  const { data: vacancyRow } = await admin.from("vacancies").select("*").eq("id", run.vacancy_id).single();
  if (!vacancyRow) throw new Error("Vacature niet gevonden");

  const vacancy = mapVacancyRowToDomain(vacancyRow as never);
  const queryPlan =
    typeof run.query_plan === "object" && run.query_plan
      ? (run.query_plan as { queries: string[]; vacancyTitle: string; locationHint: string | null; skillTerms: string[] })
      : { queries: [], vacancyTitle: vacancy.title, locationHint: vacancy.location, skillTerms: [] };

  const searchOutcome = {
    attempts: [],
    items: items.map((row: { title: string; url: string; description?: string; sourceQuery?: string; sourceProvider?: string }) => ({
      title: row.title,
      url: row.url,
      description: row.description ?? "",
      sourceQuery: row.sourceQuery ?? "",
      sourceProvider: row.sourceProvider ?? null,
    })),
    providerFailures: 0,
    allQueriesFailed: false,
  };

  const ranked = rankCandidateDiscoveryResults({ vacancy, queryPlan, searchOutcome });
  console.log(
    JSON.stringify(
      {
        runId,
        cachedItems: items.length,
        proposals: ranked.proposals.length,
        irrelevant: ranked.irrelevantCount,
        tiers: Object.fromEntries(
          ["strong_match", "potential_match", "needs_review"].map((tier) => [
            tier,
            ranked.proposals.filter((p) => p.matchTier === tier).length,
          ]),
        ),
        sample: ranked.proposals.slice(0, 5).map((p) => ({
          name: `${p.profile.firstName} ${p.profile.lastName}`,
          tier: p.matchTier,
          score: p.match.matchScore,
          linkedinUrl: p.linkedinUrl,
        })),
      },
      null,
      2,
    ),
  );
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});