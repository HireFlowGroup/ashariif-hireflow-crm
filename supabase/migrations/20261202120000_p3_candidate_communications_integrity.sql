-- P3.0 integrity hardening — tenant FKs, audit fields, status transitions via RPC

-- ---------------------------------------------------------------------------
-- Extra CHECK: concept mag geen sent_at
-- ---------------------------------------------------------------------------
alter table public.candidate_communications
  drop constraint if exists candidate_communications_concept_sent_at_check;

alter table public.candidate_communications
  add constraint candidate_communications_concept_sent_at_check
  check (delivery_status <> 'concept' or sent_at is null);

-- ---------------------------------------------------------------------------
-- Trigger: tenant-consistent foreign keys + created_by on communications
-- ---------------------------------------------------------------------------
create or replace function public.enforce_candidate_communications_tenant()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then
  if not exists (
    select 1 from public.candidates c
    where c.id = new.candidate_id and c.organization_id = new.organization_id
  ) then
    raise exception 'candidate_id hoort niet bij deze organisatie';
  end if;

  if new.vacancy_id is not null and not exists (
    select 1 from public.vacancies v
    where v.id = new.vacancy_id and v.organization_id = new.organization_id
  ) then
    raise exception 'vacancy_id hoort niet bij deze organisatie';
  end if;

  if new.pipeline_entry_id is not null and not exists (
    select 1 from public.pipeline_entries pe
    where pe.id = new.pipeline_entry_id
      and pe.organization_id = new.organization_id
      and pe.candidate_id = new.candidate_id
      and (new.vacancy_id is null or pe.vacancy_id = new.vacancy_id)
  ) then
    raise exception 'pipeline_entry_id hoort niet bij deze organisatie of koppeling';
  end if;

  if new.outreach_message_id is not null and not exists (
    select 1 from public.outreach_messages om
    where om.id = new.outreach_message_id and om.organization_id = new.organization_id
  ) then
    raise exception 'outreach_message_id hoort niet bij deze organisatie';
  end if;

  if tg_op = 'INSERT' then
    if new.delivery_status <> 'concept' then
      raise exception 'Nieuwe rijen moeten concept zijn';
    end if;
    new.created_by := auth.uid();
  elsif tg_op = 'UPDATE' then
    if current_setting('app.candidate_communication_trusted_update', true) is distinct from '1'
      and (
        new.delivery_status is distinct from old.delivery_status
        or new.sent_at is distinct from old.sent_at
        or new.outreach_message_id is distinct from old.outreach_message_id
        or new.failure_code is distinct from old.failure_code
        or new.failed_at is distinct from old.failed_at
      )
    then
      raise exception 'Statuswijzigingen alleen via beveiligde RPC-functies';
    end if;
    if current_setting('app.candidate_communication_trusted_update', true) is distinct from '1'
      and (
        new.created_by is distinct from old.created_by
        or new.approved_by is distinct from old.approved_by
        or new.approved_at is distinct from old.approved_at
      )
    then
      raise exception 'Auditvelden zijn alleen via triggers of RPC wijzigbaar';
    end if;
    if old.delivery_status = 'concept'
      and (
        new.subject is distinct from old.subject
        or new.body_text is distinct from old.body_text
        or new.recipient_email is distinct from old.recipient_email
      )
    then
      new.approved_by := auth.uid();
      new.approved_at := now();
    end if;
  end if;
  end if;
  return new;
end;
$$;

drop trigger if exists candidate_communications_tenant on public.candidate_communications;
create trigger candidate_communications_tenant
  before insert or update on public.candidate_communications
  for each row execute function public.enforce_candidate_communications_tenant();

-- ---------------------------------------------------------------------------
-- Trigger: communication events tenant + created_by
-- ---------------------------------------------------------------------------
create or replace function public.enforce_candidate_communication_events_tenant()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.candidate_communications cc
    where cc.id = new.candidate_communication_id
      and cc.organization_id = new.organization_id
  ) then
    raise exception 'candidate_communication_id hoort niet bij deze organisatie';
  end if;
  new.created_by := auth.uid();
  return new;
end;
$$;

drop trigger if exists candidate_communication_events_tenant on public.candidate_communication_events;
create trigger candidate_communication_events_tenant
  before insert on public.candidate_communication_events
  for each row execute function public.enforce_candidate_communication_events_tenant();

-- ---------------------------------------------------------------------------
-- SECURITY DEFINER RPC: status transitions (vertrouwde server-routes)
-- ---------------------------------------------------------------------------
create or replace function public.mark_candidate_communication_manual_sent(p_communication_id uuid)
returns public.candidate_communications
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid := public.current_organization_id();
  v_row public.candidate_communications;
begin
  if v_org is null then
    raise exception 'Niet geautoriseerd';
  end if;

  select * into v_row
  from public.candidate_communications
  where id = p_communication_id and organization_id = v_org
  for update;

  if not found then
    raise exception 'Communicatie niet gevonden';
  end if;

  if v_row.delivery_status <> 'concept' then
    raise exception 'Alleen concepten kunnen handmatig worden geregistreerd';
  end if;

  perform set_config('app.candidate_communication_trusted_update', '1', true);

  update public.candidate_communications
  set
    delivery_status = 'manual_sent',
    sent_at = now(),
    approved_by = auth.uid(),
    approved_at = now(),
    updated_at = now()
  where id = p_communication_id
  returning * into v_row;

  insert into public.candidate_communication_events (
    organization_id, candidate_communication_id, event_type, metadata, created_by
  ) values (
    v_org,
    p_communication_id,
    'manual_sent_recorded',
    jsonb_build_object('reasonCode', 'user_confirmed_manual_delivery'),
    auth.uid()
  );

  return v_row;
end;
$$;

create or replace function public.link_candidate_communication_provider_sent(
  p_communication_id uuid,
  p_outreach_message_id uuid
)
returns public.candidate_communications
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid := public.current_organization_id();
  v_row public.candidate_communications;
  v_om_status text;
  v_om_sent_at timestamptz;
begin
  if v_org is null then
    raise exception 'Niet geautoriseerd';
  end if;

  select status, sent_at into v_om_status, v_om_sent_at
  from public.outreach_messages
  where id = p_outreach_message_id and organization_id = v_org;

  if not found then
    raise exception 'Outreach-bericht niet gevonden';
  end if;

  if v_om_status <> 'sent' then
    raise exception 'Outreach-bericht is niet verzonden (status sent vereist)';
  end if;

  select * into v_row
  from public.candidate_communications
  where id = p_communication_id and organization_id = v_org
  for update;

  if not found then
    raise exception 'Communicatie niet gevonden';
  end if;

  if v_row.channel <> 'email' then
    raise exception 'Provider-koppeling alleen voor e-mail';
  end if;

  if v_row.outreach_message_id is not null and v_row.outreach_message_id <> p_outreach_message_id then
    raise exception 'Er is al een andere provider-koppeling';
  end if;

  perform set_config('app.candidate_communication_trusted_update', '1', true);

  update public.candidate_communications
  set
    delivery_status = 'provider_sent',
    outreach_message_id = p_outreach_message_id,
    sent_at = coalesce(v_om_sent_at, now()),
    updated_at = now()
  where id = p_communication_id
  returning * into v_row;

  insert into public.candidate_communication_events (
    organization_id, candidate_communication_id, event_type, metadata, created_by
  ) values (
    v_org,
    p_communication_id,
    'provider_linked',
    jsonb_build_object('reasonCode', 'outreach_message_sent'),
    auth.uid()
  );

  return v_row;
end;
$$;

create or replace function public.cancel_candidate_communication_concept(p_communication_id uuid)
returns public.candidate_communications
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid := public.current_organization_id();
  v_row public.candidate_communications;
begin
  if v_org is null then
    raise exception 'Niet geautoriseerd';
  end if;

  select * into v_row
  from public.candidate_communications
  where id = p_communication_id and organization_id = v_org
  for update;

  if not found then
    raise exception 'Communicatie niet gevonden';
  end if;

  if v_row.delivery_status <> 'concept' then
    raise exception 'Alleen concepten kunnen worden geannuleerd';
  end if;

  perform set_config('app.candidate_communication_trusted_update', '1', true);

  update public.candidate_communications
  set delivery_status = 'cancelled', updated_at = now()
  where id = p_communication_id
  returning * into v_row;

  insert into public.candidate_communication_events (
    organization_id, candidate_communication_id, event_type, metadata, created_by
  ) values (
    v_org,
    p_communication_id,
    'cancelled',
    '{}'::jsonb,
    auth.uid()
  );

  return v_row;
end;
$$;

revoke all on function public.mark_candidate_communication_manual_sent(uuid) from public;
revoke all on function public.link_candidate_communication_provider_sent(uuid, uuid) from public;
revoke all on function public.cancel_candidate_communication_concept(uuid) from public;

grant execute on function public.mark_candidate_communication_manual_sent(uuid) to authenticated;
grant execute on function public.link_candidate_communication_provider_sent(uuid, uuid) to authenticated;
grant execute on function public.cancel_candidate_communication_concept(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Privileges: geen brede UPDATE op statuskolommen via directe tabel-UPDATE
-- ---------------------------------------------------------------------------
revoke update on public.candidate_communications from authenticated;
grant select, insert, update (subject, body_text, recipient_email) on public.candidate_communications to authenticated;

grant select, insert on public.candidate_communication_events to authenticated;