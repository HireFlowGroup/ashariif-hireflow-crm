-- Zie scripts/candidate-sourcing-prod-schema.sql (gecombineerd productiescript)

alter table public.candidate_discovery_proposals
  add column if not exists match_tier text not null default 'needs_review';

alter table public.candidate_discovery_proposals
  drop constraint if exists candidate_discovery_proposals_match_tier_check;

alter table public.candidate_discovery_proposals
  add constraint candidate_discovery_proposals_match_tier_check
  check (match_tier in ('strong_match', 'potential_match', 'needs_review'));

alter table public.candidate_discovery_runs
  add column if not exists serp_item_cache jsonb not null default '[]'::jsonb;