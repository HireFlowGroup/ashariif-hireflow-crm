# P3.2A — Rollback plan (final immutability)

## When to rollback

- Trigger blocks legitimate concept edits (unexpected).
- Manual-sent or provider-link RPC fails after apply.
- Staging smoke shows Draft Lifecycle regression.

## What P3.2A changes (reverse in rollback)

1. `enforce_candidate_communications_tenant()` — terminal-row immutability + `trusted_update` only on `OLD.delivery_status = 'concept'`.
2. `REVOKE EXECUTE` on three RPCs from **`anon`** (integrity era often still had `anon=X` via defaults).

## Rollback SQL

Apply on staging **only with GO**. Restores pre-P3.2A trigger function (= `20261202120000` integrity body) and re-grants `anon` EXECUTE to match typical pre-2A ACL on Supabase.

```sql
-- P3.2A rollback: restore pre-2A enforce_candidate_communications_tenant() + RPC EXECUTE for anon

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

comment on function public.enforce_candidate_communications_tenant() is null;

grant execute on function public.mark_candidate_communication_manual_sent(uuid) to anon;
grant execute on function public.link_candidate_communication_provider_sent(uuid, uuid) to anon;
grant execute on function public.cancel_candidate_communication_concept(uuid) to anon;
```

**Note:** Integrity migration intentionally grants only `authenticated`; hosts that never had `anon` EXECUTE can skip the three `GRANT` lines.

## Verification after rollback

```bash
P3_STAGING_SUPABASE_URL=http://127.0.0.1:54321 npx tsx scripts/p3-integrity-hardening-validation.mts
```

| Expectation | Tests |
|-------------|--------|
| **FAIL** (pre-2A gap returns) | S4, S5, S9 sent/cancelled body patch — not blocked by terminal immutability |
| **FAIL** | S10, S11, S12 service_role tamper blocks |
| **FAIL** | S13 anon blocked (if `GRANT` to anon restored) |
| **PASS** | R4, R6, S2, S1, manual_sent / tenant checks |

## Data impact

None. Function + optional grants only; no table or row changes.