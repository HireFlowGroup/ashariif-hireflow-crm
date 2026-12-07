-- P3.2A POST-APPLY — read-only validation (vcmegbghsaqagikfxces)
-- Missing RPCs → explicit FAIL. Per-RPC effective EXECUTE for PUBLIC/anon/auth/service_role.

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
  SELECT lower(p.prosrc) AS prosrc_lc, COALESCE(obj_description(p.oid, 'pg_proc'), '') AS fn_comment
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'enforce_candidate_communications_tenant'
  LIMIT 1
),
tenant_trg AS (
  SELECT
    CASE t.tgenabled WHEN 'O' THEN 'enabled' ELSE 'disabled' END AS trigger_state,
    CASE WHEN (t.tgtype::int & 2) = 2 THEN 'BEFORE' ELSE 'AFTER' END AS timing,
    ((t.tgtype::int & 1) = 1) AS for_each_row,
    ((t.tgtype::int & 4) = 4) AS fires_insert,
    ((t.tgtype::int & 16) = 16) AS fires_update,
    p.proname AS function_name
  FROM pg_trigger t
  JOIN pg_class c ON c.oid = t.tgrelid
  JOIN pg_proc p ON p.oid = t.tgfoid
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND NOT t.tgisinternal
    AND c.relname = 'candidate_communications'
    AND t.tgname = 'candidate_communications_tenant'
  LIMIT 1
),
rpc_actual AS (
  SELECT
    p.oid,
    p.proname,
    pg_get_function_identity_arguments(p.oid) AS identity_args,
    has_function_privilege('public', p.oid, 'EXECUTE') AS public_exec,
    has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
    has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec,
    has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_exec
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
    COALESCE(a.public_exec, false) AS public_exec,
    COALESCE(a.anon_exec, false) AS anon_exec,
    COALESCE(a.auth_exec, false) AS auth_exec,
    COALESCE(a.service_exec, false) AS service_exec,
    (a.proname IS NOT NULL) AS rpc_exists,
    (a.proname IS NOT NULL AND a.identity_args = e.expected_identity_args) AS signature_ok
  FROM expected_rpc e
  LEFT JOIN rpc_actual a ON a.proname = e.expected_name
),
col_priv AS (
  SELECT
    c.column_name,
    has_column_privilege('authenticated', 'public.candidate_communications', c.column_name, 'UPDATE') AS upd
  FROM information_schema.columns c
  WHERE c.table_schema = 'public' AND c.table_name = 'candidate_communications'
),
col_priv_matrix AS (
  SELECT string_agg(c.column_name || '=' || c.upd::text, ', ' ORDER BY c.column_name) AS matrix_text
  FROM col_priv c
  WHERE c.upd OR c.column_name IN ('delivery_status', 'organization_id', 'candidate_id')
),
col_priv_upd_count AS (
  SELECT count(*)::int AS n FROM col_priv c WHERE c.upd
),
tbl_priv AS (
  SELECT
    has_table_privilege('authenticated', 'public.candidate_communications', 'INSERT') AS ins,
    has_table_privilege('authenticated', 'public.candidate_communications', 'UPDATE') AS tbl_upd,
    has_table_privilege('authenticated', 'public.candidate_communications', 'DELETE') AS del,
    has_table_privilege('authenticated', 'public.candidate_communications', 'TRUNCATE') AS trunc
),
trusted_abuse AS (
  SELECT count(*)::int AS unexpected_trusted_setters
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.prosrc ILIKE '%candidate_communication_trusted_update%'
    AND p.proname NOT IN (
      'mark_candidate_communication_manual_sent',
      'link_candidate_communication_provider_sent',
      'cancel_candidate_communication_concept',
      'enforce_candidate_communications_tenant'
    )
),
checks AS (
  SELECT 'POST-001'::text AS check_id, 'P3.2A terminal context guard (case-insensitive)'::text AS check_name,
    CASE WHEN (SELECT prosrc_lc LIKE '%communicatiecontext kan niet worden gewijzigd%' FROM fn) THEN 'PASS' ELSE 'FAIL' END AS status,
    (SELECT (prosrc_lc LIKE '%communicatiecontext kan niet worden gewijzigd%')::text FROM fn) AS actual_value,
    'true'::text AS expected_value, NULL::text AS operator_note
  UNION ALL
  SELECT 'POST-002'::text, 'P3.2A terminal content guard'::text,
    CASE WHEN (SELECT prosrc_lc LIKE '%inhoud kan alleen worden gewijzigd voor open concepten%' FROM fn) THEN 'PASS' ELSE 'FAIL' END,
    (SELECT (prosrc_lc LIKE '%inhoud kan alleen worden gewijzigd voor open concepten%')::text FROM fn), 'true', NULL
  UNION ALL
  SELECT 'POST-003', 'P3.2A function comment',
    CASE WHEN (SELECT lower(fn_comment) LIKE '%p3.2a%' FROM fn) THEN 'PASS' ELSE 'FAIL' END,
    (SELECT fn_comment FROM fn), 'contains P3.2A', NULL
  UNION ALL
  SELECT 'POST-004', 'tenant trigger active AFTER apply',
    CASE WHEN EXISTS (SELECT 1 FROM tenant_trg WHERE trigger_state='enabled' AND timing='BEFORE' AND for_each_row AND fires_insert AND fires_update AND function_name='enforce_candidate_communications_tenant')
      THEN 'PASS' ELSE 'FAIL' END,
    COALESCE((SELECT trigger_state||'/'||timing||'/fn='||function_name FROM tenant_trg),'missing'),
    'enabled/BEFORE/enforce_candidate_communications_tenant', NULL
  UNION ALL
  SELECT 'POST-005', 'no unexpected trusted_update setter RPCs',
    CASE WHEN (SELECT unexpected_trusted_setters = 0 FROM trusted_abuse) THEN 'PASS' ELSE 'FAIL' END,
    (SELECT unexpected_trusted_setters::text FROM trusted_abuse), '0', NULL
  UNION ALL
  SELECT 'POST-006', 'authenticated table DELETE/TRUNCATE on candidate_communications',
    CASE WHEN NOT (SELECT del OR trunc FROM tbl_priv) THEN 'PASS' ELSE 'WARN' END,
    (SELECT 'delete='||del||' truncate='||trunc FROM tbl_priv), 'delete=false truncate=false',
    'Direct DELETE blocked; CASCADE from candidates remains by design'
  UNION ALL
  SELECT 'POST-007'::text, 'authenticated column UPDATE matrix (informational)'::text,
    CASE WHEN (SELECT n FROM col_priv_upd_count) <= 3 THEN 'PASS' ELSE 'WARN' END,
    (SELECT matrix_text FROM col_priv_matrix),
    'only subject, body_text, recipient_email true',
    'Terminal immutability enforced in trigger for non-concept rows'
  UNION ALL
  SELECT 'POST-008', 'GRANT posture: no broadening for authenticated table UPDATE',
    CASE WHEN NOT (SELECT tbl_upd FROM tbl_priv) THEN 'PASS' ELSE 'FAIL' END,
    (SELECT 'table_update='||tbl_upd FROM tbl_priv), 'table_update=false',
    'Integrity model: column-level UPDATE only on 3 body fields'
  UNION ALL
  SELECT
    CASE r.expected_name
      WHEN 'mark_candidate_communication_manual_sent' THEN 'POST-020'
      WHEN 'link_candidate_communication_provider_sent' THEN 'POST-021'
      ELSE 'POST-022'
    END,
    'RPC exists post-apply: ' || r.expected_name,
    CASE WHEN r.rpc_exists THEN 'PASS' ELSE 'FAIL' END,
    CASE WHEN r.rpc_exists THEN 'present' ELSE 'MISSING' END, 'present', NULL
  FROM rpc_rows r
  UNION ALL
  SELECT
    CASE r.expected_name
      WHEN 'mark_candidate_communication_manual_sent' THEN 'POST-030'
      WHEN 'link_candidate_communication_provider_sent' THEN 'POST-031'
      ELSE 'POST-032'
    END,
    'RPC exact signature: ' || r.expected_name,
    CASE WHEN r.rpc_exists AND r.signature_ok THEN 'PASS' WHEN NOT r.rpc_exists THEN 'FAIL' ELSE 'FAIL' END,
    COALESCE(r.actual_identity_args,'MISSING'), r.expected_identity_args, NULL
  FROM rpc_rows r
  UNION ALL
  SELECT
    'POST-040-' || left(r.expected_name, 12),
    r.expected_name || ' PUBLIC EXECUTE',
    CASE WHEN NOT r.rpc_exists THEN 'FAIL' WHEN NOT r.public_exec THEN 'PASS' ELSE 'FAIL' END,
    r.public_exec::text, 'false', 'REVOKE ALL FROM PUBLIC in apply'
  FROM rpc_rows r
  UNION ALL
  SELECT
    'POST-041-' || left(r.expected_name, 12),
    r.expected_name || ' anon EXECUTE',
    CASE WHEN NOT r.rpc_exists THEN 'FAIL' WHEN NOT r.anon_exec THEN 'PASS' ELSE 'FAIL' END,
    r.anon_exec::text, 'false', 'REVOKE FROM anon in apply'
  FROM rpc_rows r
  UNION ALL
  SELECT
    'POST-042-' || left(r.expected_name, 12),
    r.expected_name || ' authenticated EXECUTE',
    CASE WHEN NOT r.rpc_exists THEN 'FAIL' WHEN r.auth_exec THEN 'PASS' ELSE 'FAIL' END,
    r.auth_exec::text, 'true', 'Unchanged vs integrity (already granted)'
  FROM rpc_rows r
  UNION ALL
  SELECT
    'POST-043-' || left(r.expected_name, 12),
    r.expected_name || ' service_role EXECUTE',
    CASE WHEN NOT r.rpc_exists THEN 'FAIL' WHEN r.service_exec THEN 'PASS' ELSE 'FAIL' END,
    r.service_exec::text, 'true', 'Explicit grant; ops/background only — not end-user widening'
  FROM rpc_rows r
)
SELECT check_id, check_name, status, actual_value, expected_value, operator_note
FROM checks
ORDER BY check_id;

COMMIT;