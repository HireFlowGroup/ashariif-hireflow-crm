-- Candidate discovery: commercial scale (20–30 proposals/run) + werkgever uit SERP

alter table public.candidate_discovery_proposals
  drop constraint if exists candidate_discovery_proposals_rank_check;

alter table public.candidate_discovery_proposals
  add constraint candidate_discovery_proposals_rank_check
  check (rank >= 1 and rank <= 50);

alter table public.candidate_discovery_proposals
  add column if not exists current_employer text,
  add column if not exists relevant_experience text;

comment on column public.candidate_discovery_proposals.current_employer is
  'Werkgever uit openbaar SERP-titel/snippet; geen scraping.';

comment on column public.candidate_discovery_proposals.relevant_experience is
  'Beknopte ervaring uit SERP-snippet; alleen geverifieerde tekst.';