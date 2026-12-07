-- P3.2A — Final immutability: terminal rows frozen; trusted_update only for concept→status RPCs

create or replace function public.enforce_candidate_communications_tenant()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and old.delivery_status is distinct from 'concept' then
    if (
      new.organization_id is distinct from old.organization_id
      or new.candidate_id is distinct from old.candidate_id
      or new.vacancy_id is distinct from old.vacancy_id
      or new.pipeline_entry_id is distinct from old.pipeline_entry_id
      or new.channel is distinct from old.channel
      or new.outreach_message_id is distinct from old.outreach_message_id
    ) then
      raise exception 'Communicatiecontext kan niet worden gewijzigd na afronding van het concept';
    end if;
    if (
      new.subject is distinct from old.subject
      or new.body_text is distinct from old.body_text
      or new.recipient_email is distinct from old.recipient_email
    ) then
      raise exception 'Inhoud kan alleen worden gewijzigd voor open concepten';
    end if;
    if (
      new.delivery_status is distinct from old.delivery_status
      or new.sent_at is distinct from old.sent_at
      or new.failure_code is distinct from old.failure_code
      or new.failed_at is distinct from old.failed_at
    ) then
      raise exception 'Status kan niet meer worden gewijzigd na afronding van het concept';
    end if;
    if (
      new.created_by is distinct from old.created_by
      or new.approved_by is distinct from old.approved_by
      or new.approved_at is distinct from old.approved_at
    ) then
      raise exception 'Auditvelden kunnen niet worden gewijzigd na afronding van het concept';
    end if;
  end if;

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
  elsif tg_op = 'UPDATE' and old.delivery_status = 'concept' then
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
    if (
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

comment on function public.enforce_candidate_communications_tenant() is
  'P3.2A: non-concept rows fully immutable; trusted_update only for concept status RPC transitions.';

-- RPC EXECUTE: only authenticated + service_role (revoke PUBLIC + anon)
revoke all on function public.mark_candidate_communication_manual_sent(uuid) from public;
revoke all on function public.mark_candidate_communication_manual_sent(uuid) from anon;
grant execute on function public.mark_candidate_communication_manual_sent(uuid) to authenticated;
grant execute on function public.mark_candidate_communication_manual_sent(uuid) to service_role;

revoke all on function public.link_candidate_communication_provider_sent(uuid, uuid) from public;
revoke all on function public.link_candidate_communication_provider_sent(uuid, uuid) from anon;
grant execute on function public.link_candidate_communication_provider_sent(uuid, uuid) to authenticated;
grant execute on function public.link_candidate_communication_provider_sent(uuid, uuid) to service_role;

revoke all on function public.cancel_candidate_communication_concept(uuid) from public;
revoke all on function public.cancel_candidate_communication_concept(uuid) from anon;
grant execute on function public.cancel_candidate_communication_concept(uuid) to authenticated;
grant execute on function public.cancel_candidate_communication_concept(uuid) to service_role;