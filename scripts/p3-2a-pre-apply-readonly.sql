-- P3.2A PRE-APPLY — read-only execution gate (vcmegbghsaqagikfxces)
-- Run BEFORE transactional apply. Missing RPCs → explicit FAIL rows.

BEGIN READ ONLY;

WITH expected_rpc AS (
  SELECT *
  FROM (VALUES
    ('mark_candidate_communication_manual_sent'::text, 'p_communication_id uuid'::text),
    ('link_candidate_communication_provider_sent'::text, 'p_communication_id uuid, p_outreach_message_id uuid'::text),
    ('cancel_candidate_communication_concept'::text, 'p_communication_id uuid'::text)
  ) AS v(expected_name, expected_identity_args)
),
fn AS (
  SELECT
    lower(p.prosrc) AS prosrc_lc,
    COALESCE(obj_description(p.oid, 'pg_proc'), '') AS fn_comment
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'enforce_candidate_communications_tenant'
  LIMIT 1
),
tenant_trg AS (
  SELECT
    t.tgname,
    p.proname AS function_name,
    CASE t.tgenabled WHEN 'O' THEN 'enabled' WHEN 'D' THEN 'disabled' ELSE t.tgenabled::text END AS trigger_state,
    CASE WHEN (t.tgtype::int & 2) = 2 THEN 'BEFORE' ELSE 'AFTER' END AS timing,
    ((t.tgtype::int & 1) = 1) AS for_each_row,
    ((t.tgtype::int & 4) = 4) AS fires_insert,
    ((t.tgtype::int & 16) = 16) AS fires_update,
    pg_get_triggerdef(t.oid, true) AS trigger_definition
  FROM pg_trigger t
  JOIN pg_class c ON c.oid = t.tgrelid
  JOIN pg_proc p ON p.oid = t.tgfoid
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND NOT t.tgisinternal
    AND c.relname = 'candidate_communications'
    AND t.tgname = 'candidate_communications_tenant'
  LIMIT 1
),
rpc_actual AS (
  SELECT
    p.proname,
    pg_get_function_identity_arguments(p.oid) AS identity_args,
    p.prosecdef,
    has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname IN (SELECT expected_name FROM expected_rpc)
),
rpc_rows AS (
  SELECT
    e.expected_name,
    e.expected_identity_args,
    a.identity_args AS actual_identity_args,
    COALESCE(a.prosecdef, false) AS security_definer,
    COALESCE(a.auth_exec, false) AS auth_exec,
    (a.proname IS NOT NULL) AS rpc_exists,
    (a.proname IS NOT NULL AND a.identity_args = e.expected_identity_args) AS signature_ok
  FROM expected_rpc e
  LEFT JOIN rpc_actual a ON a.proname = e.expected_name
),
checks AS (
  SELECT 'PRE-001'::text AS check_id, 'enforce_candidate_communications_tenant exists'::text AS check_name,
    CASE WHEN EXISTS (SELECT 1 FROM fn) THEN 'PASS' ELSE 'FAIL' END AS status,
    CASE WHEN EXISTS (SELECT 1 FROM fn) THEN 'present' ELSE 'missing' END AS actual_value,
    'present'::text AS expected_value, NULL::text AS operator_note
  UNION ALL
  SELECT 'PRE-002'::text, 'P3.2A body NOT yet applied (case-insensitive)'::text,
    CASE WHEN COALESCE((SELECT prosrc_lc LIKE '%communicatiecontext kan niet worden gewijzigd%'
      AND prosrc_lc LIKE '%status kan niet meer worden gewijzigd na afronding%' FROM fn), false)
      THEN 'FAIL' ELSE 'PASS' END,
    CASE WHEN COALESCE((SELECT prosrc_lc LIKE '%communicatiecontext kan niet worden gewijzigd%' FROM fn), false)
      THEN 'already_applied' ELSE 'not_applied' END, 'not_applied', 'FAIL blocks apply'
  UNION ALL
  SELECT 'PRE-003'::text, 'tenant trigger: enabled BEFORE INSERT+UPDATE FOR EACH ROW → enforce_candidate_communications_tenant'::text,
    CASE WHEN EXISTS (
      SELECT 1 FROM tenant_trg t
      WHERE t.trigger_state = 'enabled'
        AND t.timing = 'BEFORE'
        AND t.for_each_row
        AND t.fires_insert AND t.fires_update
        AND t.function_name = 'enforce_candidate_communications_tenant'
    ) THEN 'PASS' ELSE 'FAIL' END,
    COALESCE((SELECT trigger_state||'/'||timing||'/row='||for_each_row::text||'/ins='||fires_insert::text||'/upd='||fires_update::text||'/'||function_name FROM tenant_trg), 'missing'),
    'enabled/BEFORE/row=true/ins+upd/enforce_candidate_communications_tenant', NULL
  UNION ALL
  SELECT 'PRE-003b'::text, 'tenant trigger definition contains FOR EACH ROW'::text,
    CASE WHEN EXISTS (SELECT 1 FROM tenant_trg WHERE trigger_definition ILIKE '%FOR EACH ROW%') THEN 'PASS' ELSE 'FAIL' END,
    COALESCE((SELECT left(trigger_definition, 120) FROM tenant_trg), 'missing'), 'FOR EACH ROW', NULL
  UNION ALL
  SELECT
    (CASE r.expected_name
      WHEN 'mark_candidate_communication_manual_sent' THEN 'PRE-007'
      WHEN 'link_candidate_communication_provider_sent' THEN 'PRE-008'
      ELSE 'PRE-009'
    END)::text,
    ('RPC exists: ' || r.expected_name)::text,
    CASE WHEN r.rpc_exists THEN 'PASS' ELSE 'FAIL' END,
    CASE WHEN r.rpc_exists THEN 'present' ELSE 'MISSING' END, 'present', 'Explicit FAIL if RPC absent'
  FROM rpc_rows r
  UNION ALL
  SELECT
    (CASE r.expected_name
      WHEN 'mark_candidate_communication_manual_sent' THEN 'PRE-010'
      WHEN 'link_candidate_communication_provider_sent' THEN 'PRE-011'
      ELSE 'PRE-012'
    END)::text,
    ('RPC signature: ' || r.expected_name)::text,
    CASE WHEN r.rpc_exists AND r.signature_ok THEN 'PASS' WHEN NOT r.rpc_exists THEN 'FAIL' ELSE 'FAIL' END,
    COALESCE(r.actual_identity_args, 'MISSING'), r.expected_identity_args,
    'Exact pg_get_function_identity_arguments match'
  FROM rpc_rows r
  UNION ALL
  SELECT
    (CASE r.expected_name
      WHEN 'mark_candidate_communication_manual_sent' THEN 'PRE-013'
      WHEN 'link_candidate_communication_provider_sent' THEN 'PRE-014'
      ELSE 'PRE-015'
    END)::text,
    ('RPC SECURITY DEFINER: ' || r.expected_name)::text,
    CASE WHEN r.rpc_exists AND r.security_definer THEN 'PASS' WHEN NOT r.rpc_exists THEN 'FAIL' ELSE 'FAIL' END,
    r.security_definer::text, 'true', 'v_org guard inside function body'
  FROM rpc_rows r
  UNION ALL
  SELECT
    (CASE r.expected_name
      WHEN 'mark_candidate_communication_manual_sent' THEN 'PRE-016'
      WHEN 'link_candidate_communication_provider_sent' THEN 'PRE-017'
      ELSE 'PRE-018'
    END)::text,
    ('RPC authenticated EXECUTE pre-apply: ' || r.expected_name)::text,
    CASE WHEN r.rpc_exists AND r.auth_exec THEN 'PASS' WHEN NOT r.rpc_exists THEN 'FAIL' ELSE 'FAIL' END,
    r.auth_exec::text, 'true', NULL
  FROM rpc_rows r
)
SELECT check_id, check_name, status, actual_value, expected_value, operator_note
FROM checks
ORDER BY check_id;

COMMIT;