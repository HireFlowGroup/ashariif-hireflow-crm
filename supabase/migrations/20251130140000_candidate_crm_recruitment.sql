-- Candidate CRM — recruitment status, sourcing metadata, notities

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
      'new',
      'to_review',
      'selected',
      'contacted',
      'in_conversation',
      'interview',
      'hired',
      'rejected'
    )
  );

create index if not exists candidates_org_recruitment_status_idx
  on public.candidates (organization_id, recruitment_status, updated_at desc);

comment on column public.candidates.recruitment_status is
  'Recruitmentfase: nieuw, te beoordelen, geselecteerd, benaderd, in gesprek, interview, aangenomen, afgewezen.';
comment on column public.candidates.notes is 'Vrije recruiter-notities; geen automatische inhoud.';