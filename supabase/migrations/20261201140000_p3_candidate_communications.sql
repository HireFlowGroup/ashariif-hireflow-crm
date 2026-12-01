-- P3.0 — Candidate recruitment communications (foundation)
-- Concept / manual / provider delivery modes; no auto-send.

-- ---------------------------------------------------------------------------
-- candidate_communications
-- ---------------------------------------------------------------------------
create table if not exists public.candidate_communications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  candidate_id uuid not null references public.candidates (id) on delete cascade,
  vacancy_id uuid references public.vacancies (id) on delete set null,
  pipeline_entry_id uuid references public.pipeline_entries (id) on delete set null,
  channel text not null check (channel in ('linkedin_manual', 'email')),
  delivery_status text not null default 'concept'
    check (delivery_status in ('concept', 'manual_sent', 'provider_sent', 'failed', 'cancelled')),
  subject text not null default '',
  body_text text not null default '',
  recipient_email text,
  outreach_message_id uuid references public.outreach_messages (id) on delete set null,
  failure_code text,
  idempotency_key text,
  created_by uuid not null references auth.users (id) on delete restrict,
  approved_by uuid references auth.users (id) on delete set null,
  approved_at timestamptz,
  sent_at timestamptz,
  failed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint candidate_communications_provider_link_check check (
    delivery_status <> 'provider_sent'
    or outreach_message_id is not null
  ),
  constraint candidate_communications_manual_sent_at_check check (
    delivery_status not in ('manual_sent', 'provider_sent')
    or sent_at is not null
  ),
  constraint candidate_communications_failed_check check (
    delivery_status <> 'failed'
    or (failure_code is not null and failed_at is not null)
  )
);

create unique index if not exists candidate_communications_org_idempotency_unique
  on public.candidate_communications (organization_id, idempotency_key)
  where idempotency_key is not null;

create unique index if not exists candidate_communications_one_active_concept
  on public.candidate_communications (
    organization_id,
    candidate_id,
    coalesce(vacancy_id, '00000000-0000-0000-0000-000000000000'::uuid),
    channel
  )
  where delivery_status = 'concept';

create index if not exists candidate_communications_org_candidate_idx
  on public.candidate_communications (organization_id, candidate_id, created_at desc);

create index if not exists candidate_communications_org_vacancy_candidate_idx
  on public.candidate_communications (organization_id, vacancy_id, candidate_id, created_at desc)
  where vacancy_id is not null;

create index if not exists candidate_communications_outreach_message_idx
  on public.candidate_communications (outreach_message_id)
  where outreach_message_id is not null;

-- ---------------------------------------------------------------------------
-- candidate_communication_events — audit (no message body in metadata)
-- ---------------------------------------------------------------------------
create table if not exists public.candidate_communication_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  candidate_communication_id uuid not null references public.candidate_communications (id) on delete cascade,
  event_type text not null check (event_type in (
    'created',
    'updated',
    'approved',
    'manual_sent_recorded',
    'provider_linked',
    'failed',
    'cancelled',
    'opt_out_blocked'
  )),
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists candidate_communication_events_comm_idx
  on public.candidate_communication_events (candidate_communication_id, created_at desc);

drop trigger if exists candidate_communications_updated_at on public.candidate_communications;
create trigger candidate_communications_updated_at
  before update on public.candidate_communications
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.candidate_communications enable row level security;
alter table public.candidate_communication_events enable row level security;

drop policy if exists "candidate_communications_tenant" on public.candidate_communications;
create policy "candidate_communications_tenant"
  on public.candidate_communications for all to authenticated
  using (organization_id = public.current_organization_id())
  with check (organization_id = public.current_organization_id());

drop policy if exists "candidate_communication_events_tenant" on public.candidate_communication_events;
create policy "candidate_communication_events_tenant"
  on public.candidate_communication_events for all to authenticated
  using (organization_id = public.current_organization_id())
  with check (organization_id = public.current_organization_id());

grant select, insert, update on public.candidate_communications to authenticated;
grant select, insert on public.candidate_communication_events to authenticated;

comment on table public.candidate_communications is
  'Recruitment outreach ledger per candidate/vacancy; distinguishes concept, manual and provider delivery.';