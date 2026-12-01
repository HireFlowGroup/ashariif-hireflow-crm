-- Vacature-specifieke recruitmentpipeline (11 fasen). Niet-destructief: bestaande rijen worden gemapt.
-- Voer dit script uit na goedkeuring; applicatie valt terug op legacy stages zonder migratie.

alter table public.pipeline_entries
  drop constraint if exists pipeline_entries_stage_check;

update public.pipeline_entries
  set stage = 'discovered'
  where stage in ('applied', 'screening');

update public.pipeline_entries
  set stage = 'placed'
  where stage = 'hired';

alter table public.pipeline_entries
  add constraint pipeline_entries_stage_check
  check (
    stage in (
      'discovered',
      'shortlisted',
      'contacted',
      'responded',
      'screening',
      'interview',
      'submitted',
      'offer',
      'placed',
      'rejected',
      'archived'
    )
  );

comment on column public.pipeline_entries.stage is
  'Vacature-specifieke recruitmentfase (canonieke 11 statussen).';