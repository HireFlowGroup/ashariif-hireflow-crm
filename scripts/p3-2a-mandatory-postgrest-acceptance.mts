/**
 * P3.2A mandatory acceptance (A7) — PostgREST + authenticated JWT.
 * SYNTHETIC DATA ONLY (fixed test UUIDs, @example.invalid emails, test.local users).
 *
 * Allowed targets:
 *   - http://127.0.0.1:54321 / localhost (local supabase)
 *   - https://vcmegbghsaqagikfxces.supabase.co with P3_STAGING_ACCEPTANCE=1
 *
 * BLOCKED: production ref vnfobdwojldjrfpbgvvv and hireflow-ai production hosts.
 */
import { createHmac } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.P3_STAGING_SUPABASE_URL ?? "http://127.0.0.1:54321";
const PROD_REF = "vnfobdwojldjrfpbgvvv";
const STAGING_REF = "vcmegbghsaqagikfxces";
const PROD_HOST_MARKERS = ["vnfobdwojldjrfpbgvvv.supabase.co", "vnfobdwojldjrfpbgvvv"];

for (const marker of PROD_HOST_MARKERS) {
  if (SUPABASE_URL.includes(marker)) {
    console.error("BLOCKED: production Supabase host/ref");
    process.exit(2);
  }
}
if (SUPABASE_URL.includes(PROD_REF)) {
  console.error("BLOCKED: production Supabase ref in URL");
  process.exit(2);
}

const isLocal =
  SUPABASE_URL.includes("127.0.0.1") || SUPABASE_URL.includes("localhost");
const isStaging = SUPABASE_URL.includes(STAGING_REF);

if (!isLocal && !(isStaging && process.env.P3_STAGING_ACCEPTANCE === "1")) {
  console.error(
    "BLOCKED: allowed targets are localhost OR staging (vcmegbghsaqagikfxces) with P3_STAGING_ACCEPTANCE=1",
  );
  process.exit(2);
}

if (isStaging && process.env.P3_ALLOW_PRODUCTION_CREDENTIALS === "1") {
  console.error("BLOCKED: P3_ALLOW_PRODUCTION_CREDENTIALS must not be set");
  process.exit(2);
}

const SERVICE_KEY = isLocal
  ? (process.env.P3_STAGING_SERVICE_ROLE_KEY ??
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU")
  : process.env.P3_STAGING_SERVICE_ROLE_KEY;
const ANON_KEY = isLocal
  ? (process.env.P3_STAGING_ANON_KEY ??
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0")
  : process.env.P3_STAGING_ANON_KEY;
const JWT_SECRET =
  process.env.P3_STAGING_JWT_SECRET ??
  (isLocal ? "super-secret-jwt-token-with-at-least-32-characters-long" : undefined);

if (!SERVICE_KEY || !ANON_KEY) {
  console.error("BLOCKED: P3_STAGING_SERVICE_ROLE_KEY and P3_STAGING_ANON_KEY required for staging runs");
  process.exit(2);
}
if (SERVICE_KEY.includes(PROD_REF) || ANON_KEY.includes(PROD_REF)) {
  console.error("BLOCKED: API keys appear to reference production project ref");
  process.exit(2);
}

/** Synthetic fixtures — never production customer data */
const ORG_A = "11111111-1111-4111-8111-111111111111";
const ORG_B = "22222222-2222-4222-8222-222222222222";
const USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const CAND_A = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const CAND_B = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

function signUserJwt(userId: string): string {
  if (!JWT_SECRET) {
    throw new Error("P3_STAGING_JWT_SECRET required for signed JWT tests on staging");
  }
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

function clientForUser(userId: string) {
  return createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${signUserJwt(userId)}` } },
  });
}

async function seedSynthetic(admin: ReturnType<typeof createClient>) {
  await admin.from("organizations").upsert([
    { id: ORG_A, name: "P3 Synthetic Org Alpha", slug: "p3-synthetic-org-alpha" },
    { id: ORG_B, name: "P3 Synthetic Org Beta", slug: "p3-synthetic-org-beta" },
  ] as never);
  for (const u of [
    { id: USER_A, email: "p3-a7-alpha@synthetic.test.local" },
    { id: USER_B, email: "p3-a7-beta@synthetic.test.local" },
  ]) {
    const { data } = await admin.auth.admin.createUser({
      id: u.id,
      email: u.email,
      password: "password",
      email_confirm: true,
    });
    if (!data.user) await admin.auth.admin.updateUserById(u.id, { email_confirm: true });
  }
  await admin.from("profiles").upsert([
    { id: USER_A, organization_id: ORG_A, full_name: "Synthetic Alpha", role: "admin" },
    { id: USER_B, organization_id: ORG_B, full_name: "Synthetic Beta", role: "admin" },
  ] as never);
  await admin.from("candidates").upsert([
    { id: CAND_A, organization_id: ORG_A, first_name: "Syn", last_name: "Alpha", status: "new" },
    { id: CAND_B, organization_id: ORG_B, first_name: "Syn", last_name: "Beta", status: "new" },
  ] as never);
  await admin.from("candidate_communications").delete().eq("organization_id", ORG_A);
}

async function main() {
  const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
  const clientA = clientForUser(USER_A);
  const clientB = clientForUser(USER_B);
  const results: string[] = [];

  await seedSynthetic(admin);

  const idempotencyKey = `p3-a7-synthetic-${Date.now()}`;
  const { data: concept, error: insErr } = await clientA
    .from("candidate_communications")
    .insert({
      organization_id: ORG_A,
      candidate_id: CAND_A,
      channel: "email",
      delivery_status: "concept",
      subject: "A7 Original Subject",
      body_text: "A7 Original Body",
      recipient_email: "a7-original@example.invalid",
      idempotency_key: idempotencyKey,
      created_by: USER_A,
    } as never)
    .select("*")
    .single();

  if (insErr || !concept) {
    console.error(insErr);
    process.exit(1);
  }

  const id = concept.id as string;

  const { data: patched, error: patchConceptErr } = await clientA
    .from("candidate_communications")
    .update({
      subject: "A7 Patched Subject",
      body_text: "A7 Patched Body",
      recipient_email: "a7-patched@example.invalid",
    } as never)
    .eq("id", id)
    .select("subject, body_text, recipient_email")
    .single();
  results.push(
    !patchConceptErr && patched?.subject === "A7 Patched Subject"
      ? "PASS A7-01 open concept edit allowed"
      : `FAIL A7-01 concept edit: ${patchConceptErr?.message ?? "state"}`,
  );

  const { data: manual, error: manualErr } = await clientA.rpc(
    "mark_candidate_communication_manual_sent",
    { p_communication_id: id },
  );
  results.push(
    !manualErr && manual?.delivery_status === "manual_sent"
      ? "PASS A7-02 manual_sent RPC"
      : `FAIL A7-02 manual_sent: ${manualErr?.message ?? "state"}`,
  );

  const afterSend = {
    subject: manual?.subject ?? "A7 Patched Subject",
    body: manual?.body_text ?? "A7 Patched Body",
    recipient: manual?.recipient_email ?? "a7-patched@example.invalid",
  };

  const { error: tamperSubject } = await clientA
    .from("candidate_communications")
    .update({ subject: "EVIL SUBJECT" } as never)
    .eq("id", id);
  results.push(
    tamperSubject?.message?.toLowerCase().includes("inhoud kan alleen")
      ? "PASS A7-03 sent subject patch rejected"
      : `FAIL A7-03 subject: ${tamperSubject?.message ?? "allowed"}`,
  );

  const { error: tamperBody } = await clientA
    .from("candidate_communications")
    .update({ body_text: "EVIL BODY" } as never)
    .eq("id", id);
  results.push(
    tamperBody?.message?.toLowerCase().includes("inhoud kan alleen")
      ? "PASS A7-04 sent body patch rejected"
      : `FAIL A7-04 body: ${tamperBody?.message ?? "allowed"}`,
  );

  const { error: tamperRecipient } = await clientA
    .from("candidate_communications")
    .update({ recipient_email: "evil@example.invalid" } as never)
    .eq("id", id);
  results.push(
    tamperRecipient?.message?.toLowerCase().includes("inhoud kan alleen")
      ? "PASS A7-05 sent recipient patch rejected"
      : `FAIL A7-05 recipient: ${tamperRecipient?.message ?? "allowed"}`,
  );

  const { error: tamperStatus } = await clientA
    .from("candidate_communications")
    .update({ delivery_status: "concept" } as never)
    .eq("id", id);
  const statusBlocked =
    tamperStatus &&
    (tamperStatus.message?.toLowerCase().includes("permission denied") ||
      tamperStatus.message?.toLowerCase().includes("status"));
  results.push(
    statusBlocked ? "PASS A7-06 status bypass rejected" : `FAIL A7-06 status: ${tamperStatus?.message ?? "allowed"}`,
  );

  const { data: leak } = await clientB
    .from("candidate_communications")
    .select("id, subject")
    .eq("id", id);
  results.push(
    (leak ?? []).length === 0 ? "PASS A7-07 cross-tenant read blocked" : "FAIL A7-07 cross-tenant read",
  );

  const { data: finalRow } = await clientA
    .from("candidate_communications")
    .select("subject, body_text, recipient_email, delivery_status")
    .eq("id", id)
    .single();

  const intact =
    finalRow?.subject === afterSend.subject &&
    finalRow?.body_text === afterSend.body &&
    finalRow?.recipient_email === afterSend.recipient &&
    finalRow?.delivery_status === "manual_sent";
  results.push(intact ? "PASS A7-08 data unchanged after rejected patches" : "FAIL A7-08 data integrity");

  for (const line of results) console.log(line);
  process.exit(results.some((r) => r.startsWith("FAIL")) ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});