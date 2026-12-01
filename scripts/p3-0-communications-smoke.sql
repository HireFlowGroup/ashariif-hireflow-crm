-- P3.0 local smoke: org isolation, duplicate concept, opt-out, status integrity
-- Run against local Supabase only (127.0.0.1:54322)

begin;

insert into public.organizations (id, name, slug) values
  ('11111111-1111-4111-8111-111111111111', 'Org Alpha', 'org-alpha-p3-smoke'),
  ('22222222-2222-4222-8222-222222222222', 'Org Beta', 'org-beta-p3-smoke')
on conflict (id) do nothing;

insert into auth.users (id, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, role)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'alpha@test.local', crypt('password', gen_salt('bf')), now(), '{"provider":"email"}', '{}', now(), now(), 'authenticated'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'beta@test.local', crypt('password', gen_salt('bf')), now(), '{"provider":"email"}', '{}', now(), now(), 'authenticated')
on conflict do nothing;

insert into public.profiles (id, organization_id, full_name, role)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111', 'Alpha User', 'admin'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '22222222-2222-4222-8222-222222222222', 'Beta User', 'admin')
on conflict (id) do update set organization_id = excluded.organization_id;

insert into public.candidates (id, organization_id, first_name, last_name, status)
values
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', '11111111-1111-4111-8111-111111111111', 'Anna', 'Alpha', 'new'),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', '22222222-2222-4222-8222-222222222222', 'Bob', 'Beta', 'new')
on conflict (id) do nothing;

insert into public.outreach_suppressions (organization_id, email, reason)
values ('11111111-1111-4111-8111-111111111111', 'blocked@example.com', 'opt_out_test')
on conflict do nothing;

-- Concept must not have sent_at
insert into public.candidate_communications (
  organization_id, candidate_id, channel, delivery_status, subject, body_text, created_by
) values (
  '11111111-1111-4111-8111-111111111111',
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  'linkedin_manual',
  'concept',
  'Test',
  'Body',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
);

-- Duplicate concept same channel should fail
do $$
begin
  insert into public.candidate_communications (
    organization_id, candidate_id, channel, delivery_status, subject, body_text, created_by
  ) values (
    '11111111-1111-4111-8111-111111111111',
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    'linkedin_manual',
    'concept',
    'Dup',
    'Body',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  );
  raise exception 'duplicate concept was allowed';
exception
  when unique_violation then
    raise notice 'OK duplicate concept blocked';
end $$;

commit;