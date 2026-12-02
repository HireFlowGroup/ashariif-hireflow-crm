/**
 * P3 staging validation — local Supabase only (127.0.0.1).
 * Do not run against production Supabase URLs.
 */
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.P3_STAGING_SUPABASE_URL ?? "http://127.0.0.1:54321";
const SERVICE_KEY =
  process.env.P3_STAGING_SERVICE_ROLE_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const JWT_SECRET =
  process.env.P3_STAGING_JWT_SECRET ?? "super-secret-jwt-token-with-at-least-32-characters-long";
const ANON_KEY =
  process.env.P3_STAGING_ANON_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";

const PROD_MARKERS = [
  "hireflow-ai-hireflowgroup1.vercel.app",
  // add known prod project ref if linked — never use for this script
];

if (PROD_MARKERS.some((m) => SUPABASE_URL.includes(m))) {
  console.error("BLOCKED: refusing to run against production marker URL");
  process.exit(2);
}
if (!SUPABASE_URL.includes("127.0.0.1") && !SUPABASE_URL.includes("localhost")) {
  console.error(
    "BLOCKED: staging script only allows localhost Supabase. Set P3_STAGING_SUPABASE_URL to local.",
  );
  process.exit(2);
}

const ORG_A = "11111111-1111-4111-8111-111111111111";
const ORG_B = "22222222-2222-4222-8222-222222222222";
const USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const CAND_A = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const CAND_B = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

import { createHmac } from "node:crypto";

async function seedSyntheticTenants(admin: ReturnType<typeof createClient>) {
  await admin.from("organizations").upsert([
    { id: ORG_A, name: "Org Alpha", slug: "org-alpha-p3-smoke" },
    { id: ORG_B, name: "Org Beta", slug: "org-beta-p3-smoke" },
  ] as never);

  const userA = await admin.auth.admin.createUser({
    id: USER_A,
    email: "alpha-p3-staging@test.local",
    password: "password",
    email_confirm: true,
  });
  if (!userA.data.user) {
    await admin.auth.admin.updateUserById(USER_A, { email_confirm: true });
  }
  const userB = await admin.auth.admin.createUser({
    id: USER_B,
    email: "beta-p3-staging@test.local",
    password: "password",
    email_confirm: true,
  });
  if (!userB.data.user) {
    await admin.auth.admin.updateUserById(USER_B, { email_confirm: true });
  }

  await admin.from("profiles").upsert([
    { id: USER_A, organization_id: ORG_A, full_name: "Alpha User", role: "admin" },
    { id: USER_B, organization_id: ORG_B, full_name: "Beta User", role: "admin" },
  ] as never);

  await admin.from("candidates").upsert([
    {
      id: CAND_A,
      organization_id: ORG_A,
      first_name: "Anna",
      last_name: "Alpha",
      status: "new",
    },
    {
      id: CAND_B,
      organization_id: ORG_B,
      first_name: "Bob",
      last_name: "Beta",
      status: "new",
    },
  ] as never);
}

function signUserJwtSync(userId: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      aud: "authenticated",
      exp: Math.floor(Date.now() / 1000) + 3600,
      sub: userId,
      role: "authenticated",
      iss: "supabase-demo",
    }),
  ).toString("base64url");
  const data = `${header}.${payload}`;
  const sig = createHmac("sha256", JWT_SECRET).update(data).digest("base64url");
  return `${data}.${sig}`;
}

async function main() {
  const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

  const { error: migCheck } = await admin.from("candidate_communications").select("id").limit(1);
  if (migCheck?.message?.includes("does not exist")) {
    console.error("FAIL: candidate_communications missing — run supabase db reset");
    process.exit(1);
  }

  const results: string[] = [];

  await seedSyntheticTenants(admin);

  await admin
    .from("candidate_communications")
    .delete()
    .eq("organization_id", ORG_A)
    .eq("candidate_id", CAND_A);

  results.push("PASS synthetic reset for candidate A communications");

  const tokenA = signUserJwtSync(USER_A);
  const clientA = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${tokenA}` } },
  });

  const { data: alphaRows, error: alphaErr } = await clientA
    .from("candidate_communications")
    .select("id, organization_id")
    .eq("organization_id", ORG_A);

  if (alphaErr) {
    results.push(`FAIL alpha list: ${alphaErr.message}`);
  } else {
    const leak = (alphaRows ?? []).filter((r) => r.organization_id !== ORG_A);
    results.push(leak.length === 0 ? "PASS alpha tenant list" : `FAIL alpha leak ${leak.length}`);
  }

  const tokenB = signUserJwtSync(USER_B);
  const clientB = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${tokenB}` } },
  });

  const { data: betaAttempt } = await clientB
    .from("candidate_communications")
    .select("id")
    .eq("organization_id", ORG_A);

  results.push(
    (betaAttempt ?? []).length === 0 ? "PASS beta cannot read org A" : "FAIL cross-tenant read",
  );

  const { data: conceptInsert, error: insertErr } = await clientA
    .from("candidate_communications")
    .insert({
      organization_id: ORG_A,
      candidate_id: CAND_A,
      channel: "email",
      delivery_status: "concept",
      subject: "Staging API smoke",
      body_text: "Synthetic body",
      created_by: USER_A,
    } as never)
    .select("id, delivery_status, sent_at")
    .single();

  if (insertErr) {
    results.push(`FAIL concept insert: ${insertErr.message}`);
  } else if (conceptInsert?.delivery_status !== "concept" || conceptInsert?.sent_at) {
    results.push("FAIL concept has sent_at or wrong status");
  } else {
    results.push("PASS concept insert without sent_at");
  }

  const { error: firstLinkedInErr } = await clientA.from("candidate_communications").insert({
    organization_id: ORG_A,
    candidate_id: CAND_A,
    channel: "linkedin_manual",
    delivery_status: "concept",
    subject: "first-li",
    body_text: "x",
    created_by: USER_A,
  } as never);

  if (firstLinkedInErr) {
    results.push(`FAIL first linkedin concept: ${firstLinkedInErr.message}`);
  } else {
    results.push("PASS first linkedin concept");
  }

  const { error: dupErr } = await clientA.from("candidate_communications").insert({
    organization_id: ORG_A,
    candidate_id: CAND_A,
    channel: "linkedin_manual",
    delivery_status: "concept",
    subject: "dup",
    body_text: "x",
    created_by: USER_A,
  } as never);

  results.push(dupErr?.code === "23505" ? "PASS duplicate concept blocked" : "FAIL duplicate not blocked");

  const { error: supInsert } = await admin.from("outreach_suppressions").insert({
    organization_id: ORG_A,
    email: "blocked-staging@example.com",
    reason: "test",
  } as never);

  results.push(
    supInsert && supInsert.code !== "23505"
      ? `WARN suppression seed: ${supInsert.message}`
      : "PASS suppression / opt-out table writable",
  );

  for (const line of results) {
    console.log(line);
  }

  const failed = results.some((r) => r.startsWith("FAIL"));
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});