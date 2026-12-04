# P3 Preview — staging runbook (geen productie)

## Database-identiteit

| Omgeving | Supabase-project | Project-ref |
|----------|------------------|-------------|
| **Productie (niet aanraken)** | HireFlowGroup's Project | `vnfobdwojldjrfpbgvvv` |
| **Preview / staging** | HireFlow-Candidate-Discovery-Test | `vcmegbghsaqagikfxces` |

Preview-URL host: `https://vcmegbghsaqagikfxces.supabase.co`

## 1. Migratie alleen op staging

Optie A — CLI (vanuit worktree `feat/p3-1-outreach-studio`):

```bash
export SUPABASE_DB_PASSWORD='<database password uit Supabase Dashboard → Project Settings → Database>'
cd /tmp/hireflow-p3-0-20261201
npx supabase link --project-ref vcmegbghsaqagikfxces
npx supabase db push --remote
```

Optie B — SQL Editor (alleen project **HireFlow-Candidate-Discovery-Test**):

1. Preflight (read-only) — zie hoofdracht P3 release.
2. Als `candidate_communications` ontbreekt: `20261201140000_p3_candidate_communications.sql`.
3. Daarna **altijd** (met app-RPC release): `20261202120000_p3_candidate_communications_integrity.sql`.
4. Post-check + migratiehistorie voor beide versies.

Verifieer:

```sql
SELECT to_regclass('public.candidate_communications');
SELECT proname FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND proname = 'mark_candidate_communication_manual_sent';
```

## 2. Vercel Preview-omgeving (alleen Preview, niet Production)

Project: **hireflow-ai** (team hireflowgroup1)

Wijzig **alleen** voor environment **Preview**:

- `NEXT_PUBLIC_SUPABASE_URL` → `https://vcmegbghsaqagikfxces.supabase.co`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` → anon key van **vcmegbghsaqagikfxces** (Dashboard → API)
- `SUPABASE_SERVICE_ROLE_KEY` → service role van **vcmegbghsaqagikfxces**

Laat **Production**-waarden verwijzen naar **vnfobdwojldjrfpbgvvv**.

Optioneel (aanbevolen):

- `OUTREACH_STUDIO_ALLOW_LLM` = `false` (mock-only in preview)

Redeploy branch `feat/p3-1-outreach-studio` (Deployments → Redeploy).

## 3. Synthetische data (staging)

Na inloggen op preview met een testaccount op staging-DB, of via SQL Editor op staging:

Gebruik `scripts/p3-0-communications-smoke.sql` alleen op **vcmegbghsaqagikfxces**.

## 4. Verificatie

- Branch: `feat/p3-1-outreach-studio`
- **Laatste functionele staging commit (P3.1):** `16ce681` — zie `docs/acceptance/P3_1_OUTREACH_STUDIO_FUNCTIONAL_CLOSURE_2026-12-04.md`
- Preview: `https://hireflow-ai-git-feat-p3-1-outreach-studio-hireflowgroup1.vercel.app`
- Route: `/outreach/studio`
- Lokaal validatiescript (localhost DB): `npx tsx scripts/p3-staging-validation.mts`

## 5. Handmatige testflow

1. Inloggen op preview-URL
2. Open `/outreach/studio`
3. Kandidaat + vacature → genereren (mock) → opslaan als concept
4. Refresh → historie zichtbaar, status **Concept — niet verzonden**
5. Handmatig verzonden registreren (geen echte send)