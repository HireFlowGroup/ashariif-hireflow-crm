-- Optioneel productie-script: extra recruitmentstatussen (niet-destructief)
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
      'proposed',
      'hired',
      'rejected',
      'archived'
    )
  );