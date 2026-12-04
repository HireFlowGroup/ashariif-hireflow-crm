# P3.2A — Candidate communication immutability (staging runbook)

**Status:** Commit on branch; staging apply requires **separate staging GO** (not executed here).

| Item | Value |
|------|--------|
| Migration | `supabase/migrations/20261204120000_p3_2a_candidate_communications_sent_content_immutability.sql` |
| Staging project | `vcmegbghsaqagikfxces` (HireFlow-Candidate-Discovery-Test) |
| Branch | `feat/p3-1-outreach-studio` |
| Depends on | `20261201140000_p3_candidate_communications.sql`, `20261202120000_p3_candidate_communications_integrity.sql` |

## What the migration applies

1. **`CREATE OR REPLACE`** `public.enforce_candidate_communications_tenant()`:
   - Rows with `OLD.delivery_status <> 'concept'` are **fully immutable** (content, context FKs, status, audit) — **no** `trusted_update` bypass.
   - `trusted_update` applies only when `OLD.delivery_status = 'concept'` (RPC status transitions).
2. **`REVOKE EXECUTE`** on `mark_candidate_communication_manual_sent`, `link_candidate_communication_provider_sent`, `cancel_candidate_communication_concept` from **`anon`**.

No new tables, no GRANT changes on `candidate_communications` / `candidate_communication_events`.

## Production attention — still open after P3.2A

**`candidate_communication_events`:** authenticated users may still **UPDATE/DELETE** audit rows within tenant (pre-existing; validated as **S14 WARN**). Treat as **production-blocker adjacent** until a follow-up hardening phase (revoke UPDATE/DELETE; constrain INSERT). P3.2A does **not** close this gap.

## Preconditions

1. P3.0 + integrity migrations applied on staging (objects + ideally history row `20261202120000`).
2. Preview app → staging Supabase (`vcmegbghsaqagikfxces`).
3. **Not** production (`vnfobdwojldjrfpbgvvv`).

### Migration-history drift preflight

```sql
SELECT version FROM supabase_migrations.schema_migrations
WHERE version IN ('20261201140000','20261202120000','20261204120000')
ORDER BY version;

SELECT prosrc LIKE '%non-concept rows fully immutable%'
   OR obj_description('public.enforce_candidate_communications_tenant()'::regprocedure, 'pg_proc')
        LIKE '%P3.2A%'
  AS p3_2a_applied_hint
FROM pg_proc WHERE proname = 'enforce_candidate_communications_tenant';
```

If history is unreliable but integrity is live: apply **only** the P3.2A migration file in SQL Editor (do not blind `db push`).

## Apply (staging GO only)

```bash
cd <worktree> && supabase link --project-ref vcmegbghsaqagikfxces
supabase db push   # only when pending list is solely 20261204120000
```

## Post-apply verification

1. **Comment check:**

```sql
SELECT obj_description(
  'public.enforce_candidate_communications_tenant()'::regprocedure,
  'pg_proc'
);
```

2. **App smoke:** P3.1 scenarios 1–5 (concept, PATCH, manual sent).

3. **Security smoke:** concept PATCH OK → manual_sent RPC → PATCH body fails (`Inhoud kan alleen…`).

4. **Automated parity (local or CI):**

```bash
P3_STAGING_SUPABASE_URL=http://127.0.0.1:54321 npx tsx scripts/p3-integrity-hardening-validation.mts
```

Expect **17 core + S10–S13 PASS**, **S14 WARN** (events).

5. **Regression:** Outreach Studio candidate switch (no spurious 404).

## Rollback

`docs/acceptance/P3_2A_ROLLBACK.md` — restores integrity-era function + optional `anon` EXECUTE grants.

**Stop:** No merge to `main` / production deploy without separate GO.