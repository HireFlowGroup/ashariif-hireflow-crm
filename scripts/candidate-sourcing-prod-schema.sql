-- =============================================================================
-- HireFlow — Candidate Sourcing productie-schema (veilig herhaalbaar)
-- Project: vnfobdwojldjrfpbgvvv (HireFlowGroup Production)
-- Uitvoeren: Supabase Dashboard → SQL → New query → Run
-- https://supabase.com/dashboard/project/vnfobdwojldjrfpbgvvv/sql/new
--
-- Geen DROP TABLE, geen DELETE, geen RLS-policy wijzigingen.
-- Alleen ADD COLUMN / constraint vervanging / index indien ontbreekt.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. CRM: LinkedIn-URL + dedupe per organisatie
-- -----------------------------------------------------------------------------
alter table public.candidates
  add column if not exists linkedin_url text;

comment on column public.candidates.linkedin_url is
  'Genormaliseerde publieke linkedin.com/in/ URL; bron candidate sourcing.';

create unique index if not exists candidates_org_linkedin_url_uidx
  on public.candidates (organization_id, linkedin_url)
  where linkedin_url is not null;

-- -----------------------------------------------------------------------------
-- 2. Discovery proposals: schaal + SERP-metadata + beoordelingscategorie
-- -----------------------------------------------------------------------------
alter table public.candidate_discovery_proposals
  drop constraint if exists candidate_discovery_proposals_rank_check;

alter table public.candidate_discovery_proposals
  add constraint candidate_discovery_proposals_rank_check
  check (rank >= 1 and rank <= 50);

alter table public.candidate_discovery_proposals
  add column if not exists current_employer text,
  add column if not exists relevant_experience text;

comment on column public.candidate_discovery_proposals.current_employer is
  'Werkgever uit openbaar SERP-titel/snippet.';
comment on column public.candidate_discovery_proposals.relevant_experience is
  'Beknopte ervaring uit SERP-snippet; geverifieerde tekst alleen.';

alter table public.candidate_discovery_proposals
  add column if not exists match_tier text not null default 'needs_review';

alter table public.candidate_discovery_proposals
  drop constraint if exists candidate_discovery_proposals_match_tier_check;

alter table public.candidate_discovery_proposals
  add constraint candidate_discovery_proposals_match_tier_check
  check (match_tier in ('strong_match', 'potential_match', 'needs_review'));

comment on column public.candidate_discovery_proposals.match_tier is
  'Recruiter-categorie: strong_match | potential_match | needs_review.';

-- -----------------------------------------------------------------------------
-- 3. Discovery runs: cache SERP-items voor herbeoordeling (geen nieuwe API)
-- -----------------------------------------------------------------------------
alter table public.candidate_discovery_runs
  add column if not exists serp_item_cache jsonb not null default '[]'::jsonb;

comment on column public.candidate_discovery_runs.serp_item_cache is
  'Publieke SERP-hits (title, url, snippet) voor her-ranking zonder provider-calls.';

-- 4. CRM recruitmentvelden op candidates
alter table public.candidates
  add column if not exists current_employer text,
  add column if not exists sourcing_match_score integer check (
    sourcing_match_score is null or (sourcing_match_score >= 0 and sourcing_match_score <= 100)
  ),
  add column if not exists sourcing_match_tier text,
  add column if not exists recruitment_status text not null default 'new',
  add column if not exists notes text;

alter table public.candidates
  drop constraint if exists candidates_sourcing_match_tier_check;

alter table public.candidates
  add constraint candidates_sourcing_match_tier_check
  check (
    sourcing_match_tier is null
    or sourcing_match_tier in ('strong_match', 'potential_match', 'needs_review')
  );

alter table public.candidates
  drop constraint if exists candidates_recruitment_status_check;

alter table public.candidates
  add constraint candidates_recruitment_status_check
  check (
    recruitment_status in (
      'new', 'to_review', 'selected', 'contacted',
      'in_conversation', 'interview', 'hired', 'rejected'
    )
  );

commit;

-- -----------------------------------------------------------------------------
-- Verificatie (optioneel — apart uitvoeren mag ook)
-- -----------------------------------------------------------------------------
-- select column_name, data_type
-- from information_schema.columns
-- where table_schema = 'public'
--   and table_name in ('candidates', 'candidate_discovery_proposals', 'candidate_discovery_runs')
--   and column_name in ('linkedin_url', 'current_employer', 'relevant_experience', 'match_tier', 'serp_item_cache');