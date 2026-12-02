/**
 * P3.0 integrity hardening — PostgREST + JWT (local Supabase only).
 */
import { createHmac } from "node:crypto";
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

const ORG_A = "11111111-1111-4111-8111-111111111111";
const ORG_B = "22222222-2222-4222-8222-222222222222";
const USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const CAND_A = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const CAND_B = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

if (!SUPABASE_URL.includes("127.0.0.1") && !SUPABASE_URL.includes("localhost")) {
  console.error("BLOCKED: local Supabase only");
  process.exit(2);
}

function signUserJwt(userId: string): string {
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
  const token = signUserJwt(userId);
  return createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

async function seed(admin: ReturnType<typeof createClient>) {
  await admin.from("organizations").upsert([
    { id: ORG_A, name: "Org Alpha", slug: "org-alpha-p3-smoke" },
    { id: ORG_B, name: "Org Beta", slug: "org-beta-p3-smoke" },
  ] as never);

  const { data: authA } = await admin.auth.admin.createUser({
    id: USER_A,
    email: "alpha-p3-integrity@test.local",
    password: "password",
    email_confirm: true,
  });
  if (!authA.user) {
    await admin.auth.admin.updateUserById(USER_A, { email_confirm: true });
  }
  const { data: authB } = await admin.auth.admin.createUser({
    id: USER_B,
    email: "beta-p3-integrity@test.local",
    password: "password",
    email_confirm: true,
  });
  if (!authB.user) {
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
    { id: CAND_B, organization_id: ORG_B, first_name: "Bob", last_name: "Beta", status: "new" },
  ] as never);

  const companyId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
  await admin.from("companies").upsert({
    id: companyId,
    organization_id: ORG_A,
    name: "P3 Integrity Co",
  } as never);

  await admin.from("candidate_communications").delete().eq("organization_id", ORG_A);
  await admin.from("candidate_communications").delete().eq("organization_id", ORG_B);
}

async function main() {
  const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
  const mig = await admin
    .from("candidate_communications")
    .select("id")
    .limit(1);
  if (mig.error?.message?.includes("does not exist")) {
    console.error("FAIL: run supabase db reset (both P3 migrations)");
    process.exit(1);
  }

  await seed(admin);

  const clientA = clientForUser(USER_A);
  const clientB = clientForUser(USER_B);
  const results: string[] = [];

  // R1 cross-tenant FK on insert
  const { error: crossFk } = await clientA.from("candidate_communications").insert({
    organization_id: ORG_A,
    candidate_id: CAND_B,
    channel: "email",
    delivery_status: "concept",
    subject: "x",
    body_text: "y",
    created_by: USER_B,
  } as never);
  results.push(
    crossFk ? "PASS R1 cross-tenant candidate_id blocked" : "FAIL R1 cross-tenant candidate_id",
  );

  // R2 concept + sent_at
  const { error: conceptSentAt } = await clientA.from("candidate_communications").insert({
    organization_id: ORG_A,
    candidate_id: CAND_A,
    channel: "email",
    delivery_status: "concept",
    subject: "x",
    body_text: "y",
    sent_at: new Date().toISOString(),
    created_by: USER_A,
  } as never);
  results.push(
    conceptSentAt
      ? "PASS R3 concept cannot have sent_at"
      : "FAIL R3 concept with sent_at allowed",
  );

  // Legitimate concept
  const { data: concept, error: conceptErr } = await clientA
    .from("candidate_communications")
    .insert({
      organization_id: ORG_A,
      candidate_id: CAND_A,
      channel: "email",
      delivery_status: "concept",
      subject: "Legit",
      body_text: "Body",
      created_by: "00000000-0000-0000-0000-000000000099",
    } as never)
    .select("id, created_by")
    .single();

  if (conceptErr || !concept) {
    results.push(`FAIL legitimate concept: ${conceptErr?.message ?? "missing"}`);
  } else {
    results.push(concept.created_by === USER_A ? "PASS R5 created_by forced to auth.uid()" : "FAIL R5 created_by spoof");
    const commId = concept.id as string;

    // R4 direct provider_sent update
    const { error: directProvider } = await clientA
      .from("candidate_communications")
      .update({
        delivery_status: "provider_sent",
        outreach_message_id: "00000000-0000-0000-0000-000000000001",
        sent_at: new Date().toISOString(),
      } as never)
      .eq("id", commId);
    results.push(
      directProvider
        ? "PASS R4 direct provider_sent update blocked"
        : "FAIL R4 direct provider_sent update",
    );

    // Legit manual via RPC
    const { data: manual, error: manualErr } = await clientA.rpc(
      "mark_candidate_communication_manual_sent",
      { p_communication_id: commId },
    );
    results.push(
      !manualErr && manual?.delivery_status === "manual_sent"
        ? "PASS legitimate manual_sent RPC"
        : `FAIL legitimate manual_sent: ${manualErr?.message ?? "state"}`,
    );

    // R2 event org mismatch
    const { data: concept2 } = await clientA
      .from("candidate_communications")
      .insert({
        organization_id: ORG_A,
        candidate_id: CAND_A,
        channel: "linkedin_manual",
        delivery_status: "concept",
        subject: "Li",
        body_text: "b",
        created_by: USER_A,
      } as never)
      .select("id")
      .single();

    if (concept2?.id) {
      const { error: eventCross } = await clientA.from("candidate_communication_events").insert({
        organization_id: ORG_B,
        candidate_communication_id: concept2.id,
        event_type: "updated",
        metadata: {},
        created_by: USER_A,
      } as never);
      results.push(
        eventCross ? "PASS R2 event org isolation" : "FAIL R2 event org isolation",
      );

      const { data: ev, error: evErr } = await clientA
        .from("candidate_communication_events")
        .insert({
          organization_id: ORG_A,
          candidate_communication_id: concept2.id,
          event_type: "updated",
          metadata: { note: "ok" },
          created_by: USER_B,
        } as never)
        .select("created_by")
        .single();
      results.push(
        !evErr && ev?.created_by === USER_A
          ? "PASS R5 event created_by forced"
          : `FAIL R5 event created_by: ${evErr?.message ?? ev?.created_by}`,
      );
    }

    // Provider link without sent outreach — create draft outreach
    const { data: emailConcept } = await clientA
      .from("candidate_communications")
      .insert({
        organization_id: ORG_A,
        candidate_id: CAND_A,
        channel: "email",
        delivery_status: "concept",
        subject: "Mail",
        body_text: "b",
        recipient_email: "test@example.com",
        created_by: USER_A,
      } as never)
      .select("id")
      .single();

    const { data: outreach } = await admin
      .from("outreach_messages")
      .insert({
        organization_id: ORG_A,
        company_id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
        status: "draft",
        subject: "o",
        body_text: "o",
        recipient_email: "test@example.com",
        idempotency_key: `p3-integrity-${Date.now()}`,
        created_by: USER_A,
      } as never)
      .select("id")
      .single();

    if (emailConcept?.id && outreach?.id) {
      const { error: badLink } = await clientA.rpc("link_candidate_communication_provider_sent", {
        p_communication_id: emailConcept.id,
        p_outreach_message_id: outreach.id,
      });
      results.push(
        badLink ? "PASS R4 provider_sent requires outreach sent" : "FAIL R4 draft outreach link",
      );

      await admin
        .from("outreach_messages")
        .update({ status: "sent", sent_at: new Date().toISOString() } as never)
        .eq("id", outreach.id);

      const { data: linked, error: goodLink } = await clientA.rpc(
        "link_candidate_communication_provider_sent",
        {
          p_communication_id: emailConcept.id,
          p_outreach_message_id: outreach.id,
        },
      );
      results.push(
        !goodLink && linked?.delivery_status === "provider_sent"
          ? "PASS legitimate provider_sent RPC"
          : `FAIL legitimate provider_sent: ${goodLink?.message ?? "state"}`,
      );
    }
  }

  // R6 privileges: beta cannot read org A
  const { data: leak } = await clientB
    .from("candidate_communications")
    .select("id")
    .eq("organization_id", ORG_A);
  results.push((leak ?? []).length === 0 ? "PASS R6 tenant RLS" : "FAIL R6 tenant RLS");

  for (const line of results) console.log(line);
  process.exit(results.some((r) => r.startsWith("FAIL")) ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});