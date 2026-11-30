-- =============================================================================
-- HireFlow — CRM-metadata backfill (geen DELETE, geen merge)
-- Na candidate_crm_recruitment.sql; veilig herhaalbaar.
-- Vult linkedin_url, match-tier/score en werkgever vanuit opgeslagen proposals.
-- =============================================================================

begin;

update public.candidates c
set
  linkedin_url = coalesce(c.linkedin_url, p.linkedin_url),
  current_employer = coalesce(c.current_employer, p.current_employer),
  sourcing_match_tier = coalesce(c.sourcing_match_tier, p.match_tier),
  sourcing_match_score = coalesce(c.sourcing_match_score, p.match_score)
from public.candidate_discovery_proposals p
where
  p.saved_candidate_id = c.id
  and p.approval_status = 'saved';

commit;

-- Optioneel: controle
-- select id, first_name, last_name, linkedin_url, sourcing_match_tier
-- from public.candidates where source ilike 'linkedin_xray%' order by updated_at desc limit 10;