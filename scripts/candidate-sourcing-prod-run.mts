/**
 * Controlled production candidate sourcing (max 3 SerpAPI-equivalent queries via provider chain).
 * Requires: .env.local with production Supabase URL (vnfobdwojldjrfpbgvvv), SERPAPI_API_KEY,
 * SUPABASE_SERVICE_ROLE_KEY, and PROD_PILOT_EMAIL / PROD_PILOT_PASSWORD (or QA_* on prod).
 */
import { createClient } from "@supabase/supabase-js";
import { writeFileSync } from "node:fs";
import path from "node:path";

const PROD_REF = "vnfobdwojldjrfpbgvvv";
const PROD_URL = `https://${PROD_REF}.supabase.co`;
const MAX_QUERIES = 3;

const report: Record<string, unknown> = {
  startedAt: new Date().toISOString(),
  prodRef: PROD_REF,
  maxQueries: MAX_QUERIES,
};

async function main(): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.includes(PROD_REF)
    ? process.env.NEXT_PUBLIC_SUPABASE_URL
    : PROD_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  if (!service) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY ontbreekt.");
  }
  if (!process.env.SERPAPI_API_KEY) {
    throw new Error("SERPAPI_API_KEY ontbreekt in omgeving.");
  }

  process.env.CANDIDATE_DISCOVERY_MAX_QUERIES = String(MAX_QUERIES);
  process.env.CANDIDATE_DISCOVERY_ENABLED = "true";

  const admin = createClient(url, service, { auth: { persistSession: false } });
  const colProbe = await admin.from("candidates").select("linkedin_url").limit(1);
  if (colProbe.error?.message?.includes("linkedin_url")) {
    report.migrationWarning =
      "candidates.linkedin_url ontbreekt — CRM dedupe via proposals; voer migratie 20251127120000 uit.";
  }

  const discoveryProbe = await admin.from("candidate_discovery_runs").select("id").limit(1);
  if (discoveryProbe.error) {
    throw new Error(
      `candidate_discovery_runs niet beschikbaar: ${discoveryProbe.error.message}`,
    );
  }

  let authed = createClient(url, service, { auth: { persistSession: false } });

  const email = process.env.PROD_PILOT_EMAIL ?? process.env.QA_TEST_EMAIL;
  const password = process.env.PROD_PILOT_PASSWORD ?? process.env.QA_TEST_PASSWORD;
  let orgId = process.env.PROD_ORGANIZATION_ID ?? "";
  let userId = process.env.PROD_USER_ID ?? "";

  if (email && password && anon) {
    authed = createClient(url, anon, { auth: { persistSession: false } });
    const { data: authData, error: authError } = await authed.auth.signInWithPassword({
      email,
      password,
    });
    if (authError || !authData.user) {
      throw new Error(authError?.message ?? "Login mislukt");
    }
    userId = authData.user.id;
    const { data: profile } = await authed
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .maybeSingle();
    if (!profile?.organization_id) {
      throw new Error("Geen organization_id op profiel.");
    }
    orgId = profile.organization_id as string;
  } else {
    const { data: profile } = await admin
      .from("profiles")
      .select("id, organization_id")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (!profile?.organization_id || !profile.id) {
      throw new Error("Geen profiel gevonden op productie.");
    }
    orgId = profile.organization_id as string;
    userId = profile.id as string;
    report.authMode = "service_role_bootstrap";
  }

  const { data: vacancies } = await admin
    .from("vacancies")
    .select("id, title, location, status, company_id")
    .eq("organization_id", orgId)
    .in("status", ["open", "draft", "on_hold"])
    .order("updated_at", { ascending: false })
    .limit(30);

  let vacancy =
    vacancies?.find((v) => /recruit/i.test(v.title ?? ""))
    ?? vacancies?.find((v) => v.status === "open")
    ?? vacancies?.[0];

  if (!vacancy) {
    const { data: company } = await admin
      .from("companies")
      .select("id")
      .eq("organization_id", orgId)
      .limit(1)
      .maybeSingle();
    if (!company?.id) {
      throw new Error("Geen vacature of bedrijf in CRM — maak eerst een vacature aan in de UI.");
    }
    const { data: created, error: createError } = await admin
      .from("vacancies")
      .insert({
        organization_id: orgId,
        company_id: company.id,
        title: "Corporate Recruiter",
        location: "Rotterdam",
        status: "open",
        employment_type: "full_time",
        description: "Talent Acquisition / Corporate Recruiter voor sourcing-validatie.",
        requirements: "Recruitment, talent acquisition, voorkeur zorg.",
      } as never)
      .select("id, title, location, status")
      .single();
    if (createError || !created) {
      throw new Error(createError?.message ?? "Kon geen validatievacature aanmaken.");
    }
    vacancy = created;
    report.vacancyBootstrap = true;
  }

  report.vacancy = { id: vacancy.id, title: vacancy.title, location: vacancy.location };

  const { buildCandidateSourcingQueryPlan } = await import(
    "../src/features/candidate-discovery/services/candidate-sourcing-query-builder.service.ts"
  );
  const { runCandidateDiscoverySearch } = await import(
    "../src/features/candidate-discovery/services/candidate-discovery-search.service.ts"
  );
  const { prepareSerpApiDiscoveryQuery } = await import(
    "../src/features/company-finder/discovery/discovery-serpapi-query.service.ts"
  );
  const { rankCandidateDiscoveryResults } = await import(
    "../src/features/candidate-discovery/services/candidate-discovery-rank.service.ts"
  );
  const { SupabaseCandidateDiscoveryRepository } = await import(
    "../src/features/candidate-discovery/repositories/supabase-candidate-discovery.repository.ts"
  );
  const { mapVacancyRowToDomain } = await import(
    "../src/features/vacancies/repositories/vacancy.mapper.ts"
  );
  const { getCandidateDiscoveryConfig } = await import(
    "../src/features/candidate-discovery/config/candidate-discovery.config.ts"
  );

  const criteria = {
    vacancyId: vacancy.id,
    jobTitle: "Corporate Recruiter",
    additionalJobTitles: ["Talent Acquisition Specialist"],
    location: "Rotterdam",
    locationRadiusKm: 25,
    industry: "healthcare",
    skills: ["recruitment", "talent acquisition"],
    keywords: ["zorg", "healthcare"],
    naturalLanguageInstructions:
      "Rotterdam en omgeving, alle sectoren, voorkeur ervaring in de zorg, publiek LinkedIn-profiel",
  };

  const vacancyDomain = mapVacancyRowToDomain({
    id: vacancy.id,
    organization_id: orgId,
    company_id: (vacancy as { company_id?: string }).company_id ?? "",
    owner_id: null,
    title: vacancy.title,
    description: null,
    location: vacancy.location,
    employment_type: "full_time",
    salary_min: null,
    salary_max: null,
    status: (vacancy.status ?? "open") as "open",
    requirements: "Recruitment, talent acquisition, voorkeur zorg.",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });

  const queryPlan = buildCandidateSourcingQueryPlan({ vacancy: vacancyDomain, criteria });
  const config = getCandidateDiscoveryConfig();
  const repository = new SupabaseCandidateDiscoveryRepository(admin);

  const run = await repository.createRun({
    organizationId: orgId,
    vacancyId: vacancy.id,
    createdBy: userId,
    status: "running",
    queries: queryPlan.queries,
    queryPlan,
    minMatchScoreUsed: config.minMatchScore,
  });

  await repository.updateRun(orgId, run.id, { startedAt: new Date().toISOString() });

  const serpExecutor = async (query: string, maxResults: number) => {
    const apiKey = process.env.SERPAPI_API_KEY;
    if (!apiKey) throw new Error("SERPAPI_API_KEY ontbreekt");
    const effectiveQuery = prepareSerpApiDiscoveryQuery(query);
    const url = new URL("https://serpapi.com/search.json");
    url.searchParams.set("engine", "google");
    url.searchParams.set("q", effectiveQuery);
    url.searchParams.set("num", String(Math.min(maxResults, 10)));
    url.searchParams.set("gl", "nl");
    url.searchParams.set("hl", "nl");
    url.searchParams.set("api_key", apiKey);
    const response = await fetch(url.toString());
    const body = await response.text();
    if (!response.ok) {
      throw new Error(`SerpAPI HTTP ${response.status}: ${body.slice(0, 160)}`);
    }
    const payload = JSON.parse(body) as {
      organic_results?: Array<{ title?: string; link?: string; snippet?: string }>;
    };
    const results = (payload.organic_results ?? [])
      .filter((row) => row.title && row.link)
      .map((row) => ({
        title: row.title!.trim(),
        url: row.link!.trim(),
        description: row.snippet?.trim() ?? "",
      }));
    return {
      results,
      meta: {
        providerId: "serpapi",
        fromCache: false,
        attempt: 1,
        usedFallback: false,
        fallbacksAttempted: [],
        durationMs: 0,
      },
    };
  };

  const searchOutcome = await runCandidateDiscoverySearch({
    queries: queryPlan.queries,
    executor: serpExecutor,
  });

  const rankOutcome = rankCandidateDiscoveryResults({
    vacancy: vacancyDomain,
    queryPlan,
    searchOutcome,
  });

  const { inserted } = await repository.insertProposals({
    organizationId: orgId,
    vacancyId: vacancy.id,
    runId: run.id,
    ranked: rankOutcome.proposals,
  });

  const updatedRun = await repository.updateRun(orgId, run.id, {
    status:
      searchOutcome.providerFailures > 0 && rankOutcome.proposals.length > 0
        ? "partial"
        : "completed",
    searchAttempts: searchOutcome.attempts,
    proposalCount: inserted.length,
    belowThresholdCount: rankOutcome.belowMinScoreCount,
    ineligibleCount: rankOutcome.ineligibleCount,
    duplicateUrlCount: rankOutcome.duplicateUrlCount,
    providerFailures: searchOutcome.providerFailures,
    completedAt: new Date().toISOString(),
  });

  const result = { run: updatedRun, proposals: inserted };

  report.runId = result.run.id;
  report.runStatus = result.run.status;
  report.searchAttempts = result.run.searchAttempts;
  report.proposalCount = result.proposals.length;
  report.belowThresholdCount = rankOutcome.belowMinScoreCount;
  report.ineligibleCount = rankOutcome.ineligibleCount;
  report.duplicateUrlCount = rankOutcome.duplicateUrlCount;
  report.proposals = result.proposals.map((p) => ({
    id: p.id,
    name: `${p.firstName} ${p.lastName}`,
    role: p.candidateCurrentRole,
    location: p.location,
    linkedinUrl: p.linkedinUrl,
    matchScore: p.matchScore,
    missing: p.matchMissingInfo,
    rationale: p.matchRationale.slice(0, 4),
    provider: p.sourceProvider,
  }));

  let serpCalls = 0;
  for (const attempt of result.run.searchAttempts ?? []) {
    if (attempt.success) serpCalls += 1;
  }
  report.approxProviderSearchCalls = serpCalls;
  report.finishedAt = new Date().toISOString();

  if (result.proposals[0]) {
    const { buildCandidateSourcingOutreachDraft } = await import(
      "../src/features/candidate-discovery/services/candidate-sourcing-outreach-draft.service.ts"
    );
    const { createVacanciesServiceFromClient } = await import(
      "../src/features/vacancies/create-vacancies-service.ts"
    );
    const { toVacancyId } = await import("../src/features/vacancies/domain/index.ts");
    const vacanciesService = createVacanciesServiceFromClient(authed as never);
    const vacancyDomain = await vacanciesService.getVacancy(
      { organizationId: orgId, userId },
      toVacancyId(vacancy.id),
    );
    report.outreachDraftSample = buildCandidateSourcingOutreachDraft(
      result.proposals[0],
      vacancyDomain,
    );
  }

  const outPath = path.join(process.cwd(), "scripts/candidate-sourcing-prod-run-report.json");
  writeFileSync(outPath, JSON.stringify(report, null, 2), "utf8");
  console.log(JSON.stringify(report, null, 2));
}

main().catch((error) => {
  report.error = error instanceof Error ? error.message : String(error);
  report.finishedAt = new Date().toISOString();
  const outPath = path.join(process.cwd(), "scripts/candidate-sourcing-prod-run-report.json");
  writeFileSync(outPath, JSON.stringify(report, null, 2), "utf8");
  console.error(report.error);
  process.exit(1);
});