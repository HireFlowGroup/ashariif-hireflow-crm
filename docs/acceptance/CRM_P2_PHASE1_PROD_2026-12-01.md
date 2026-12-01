# CRM P2 Fase 1 — Productieacceptatie

**Datum:** 1 december 2026  
**Omgeving:** Vercel productie (`hireflow-ai-hireflowgroup1`)  
**Deploy-commit:** `95116cb` — fix(crm): P2 reliability for pipeline joins and vacancy links  
**Vorige baseline:** `e0d2468` (P0/P1)  
**Scope:** REL-001, REL-010, REL-011, REL-012 (geen nieuwe functionaliteit)

---

## Status

| Laag | Besluit |
|------|---------|
| Handmatige acceptatie (gebruiker) | **Geslaagd** |
| Technische verificatie (agent, read-only) | **Geslaagd** |
| P2 Fase 1 totaal | **Geslaagd voor afsluiting** |

*Definitieve business-sign-off: gebruiker na review van dit document.*

---

## Handmatige productie-scenario's (bevestigd door gebruiker)

| Scenario | Resultaat |
|----------|-----------|
| Behoud bestaande vacaturekoppelingen | Geslaagd |
| Preventie dubbele vacaturekoppelingen | Geslaagd |
| Gedeeltelijk succesvolle bulk-koppelingen | Geslaagd |
| Foutafhandeling bij bestaande koppelingen | Geslaagd |
| Onafhankelijke vacaturefasen | Geslaagd |
| CRM-status, notities, matchscores ongewijzigd | Geslaagd |
| P0/P1-regressie | Geslaagd |

---

## Technische acceptatie REL-001 t/m REL-012

### REL-001 — Join-logica

| Controle | Methode | Resultaat |
|----------|---------|-----------|
| Geen silent drop van `pipeline_entries` | Code-review `mapPipelineRowsToVacancyLinks`, `getDetail`, `listCrm` @ `95116cb` | **Geslaagd** |
| Placeholder bij ontbrekende vacature (zelfde org-filter) | Unit test `pipeline-vacancy-join.test.ts` | **Geslaagd** |
| Vacatures-query fout → exception i.p.v. stil leeg | Repository `vacancyLookupError` check | **Geslaagd** |
| Cross-org gegevens in placeholder | Alleen `vacancyId` + generieke titel | **Geslaagd** |

### REL-010 — Write-path unique / concurrent

| Controle | Methode | Resultaat |
|----------|---------|-----------|
| `23505` alleen succes na `pipelineEntryExists` | Code + `vacancy-pipeline.service.test.ts` | **Geslaagd** |
| Bestaande link → `already_linked` (geen overschrijven) | Unit test + handmatig prod | **Geslaagd** |

### REL-011 — Bulk-transparantie

| Controle | Methode | Resultaat |
|----------|---------|-----------|
| `failed[]` bij ontbrekende kandidaat; loop gaat door | Code `linkCandidatesToVacancy` | **Geslaagd** |
| HTTP-status 422 bij `linked=0` + failures | `link-candidates-result.test.ts` | **Geslaagd** |
| HTTP **409** bij `linked=0` + alleen `alreadyLinked` | `link-candidates-result.test.ts` + handmatig prod | **Geslaagd** |
| HTTP 201 bij partial success (`linked>0`) | `link-candidates-result.test.ts` + handmatig prod | **Geslaagd** |
| API-body bevat `linked`, `alreadyLinked`, `failed` | POST route @ `95116cb` | **Geslaagd** |

### REL-012 — UI bulk/link

| Controle | Methode | Resultaat |
|----------|---------|-----------|
| Geen sluiten bij `linked === 0` (4xx) | `link-candidate-to-vacancy-dialog.tsx` | **Geslaagd** |
| Partial messaging | Handmatig prod + code | **Geslaagd** |

---

## HTTP 409 (dubbele koppeling)

| Bron | Bewijs |
|------|--------|
| `httpStatusForLinkCandidatesResult({ linked: 0, alreadyLinked: […], failed: [] })` → **409** | Geautomatiseerd (5 tests) |
| Productie | Bevestigd handmatig door gebruiker |

---

## Database-integriteit & gelijktijdige requests

| Controle | Resultaat | Opmerking |
|----------|-----------|-----------|
| `unique (vacancy_id, candidate_id)` | **Bewezen** (schema) | Geen dubbele rijen |
| Bestaande fasen/notities bij link | **Bewezen** (geen UPDATE op andere rows) | Handmatig bevestigd |
| Gelijktijdige dubbele POST | **Gedeeltelijk bewezen** | Code-pad `23505` + verify / `already_linked`; geen load-test op prod |
| Transactionele all-or-nothing bulk | **Niet geïmplementeerd** | **Residueel risico P2** (zie hieronder) |

Optionele read-only prod-check (SQL Editor):

```sql
SELECT vacancy_id, candidate_id, count(*)
FROM public.pipeline_entries
GROUP BY vacancy_id, candidate_id
HAVING count(*) > 1;
```

Verwacht: **0 rijen**.

---

## Geen externe sourcing bij handmatige koppeling

| Controle | Resultaat |
|----------|-----------|
| POST `/api/vacancies/[vacancyId]/candidates` importeert geen discovery/sourcing providers | **Geslaagd** (grep: geen matches) |
| Pad = auth + `CandidatesService` + `pipeline_entries` insert | **Geslaagd** |

---

## Organisatie-isolatie & RLS

| Controle | Resultaat |
|----------|-----------|
| Alle writes met `organization_id` uit auth-context | **Geslaagd** |
| Vacature open + kandidaat binnen org vóór insert | **Geslaagd** |
| RLS tenant policies (bestaand schema) | **Ongewijzigd; geen regressie getest via SQL Editor in deze ronde** |

---

## API ↔ database-consistentie

| Scenario | Verwacht | Verificatie |
|----------|----------|-------------|
| 201 + `linked: N` | N nieuwe `pipeline_entries` | Handmatig prod + code |
| 409 + `alreadyLinked` | Geen extra rien | Handmatig prod |
| 422 + `failed` | Geen insert voor gefaalde IDs | Code + handmatig partial bulk |
| Bestaande koppelingen | Stages ongewijzigd bij dup-link | Handmatig prod |

---

## Regressietests (lokaal, commit `95116cb`)

| Suite | Resultaat |
|-------|-----------|
| P2-gericht (11 tests) | **11/11** |
| Volledige vitest | **638/638** |
| Typecheck / build (bij deploy) | **Geslaagd** |
| ESLint | 0 errors (warnings bestaand) |

Uitgevoerd in geïsoleerde worktree; geen productiedata gewijzigd.

---

## Resterende risico's (geen kritieke blockers voor P2-sluiting)

| ID | Risico | Prio | Blocker? |
|----|--------|------|----------|
| P2-RES-01 | Bulk zonder DB-transactie: partial commit bij exception na eerdere inserts | P2 | **Nee** — transparant via `failed[]`; acceptatie geslaagd |
| P2-RES-02 | Concurrent load niet formeel load-tested | P3 | **Nee** |
| P2-RES-03 | Globale matchscore vs per-vacature proposal (P0/P3) | P3 | **Nee** |

**Kritieke blockers:** geen.

---

## Gerelateerde documentatie

- `docs/acceptance/CRM_P0_P1_PROD_2026-12-01.md`
- Deploy: `95116cb` op `main`; productie-URL: https://hireflow-ai-hireflowgroup1.vercel.app

---

## Formele sign-off

| Partij | Datum | Besluit |
|--------|-------|---------|
| Handmatige productieacceptatie (gebruiker) | 2026-12-01 | **Geslaagd** |
| Technische acceptatie (read-only + vitest) | 2026-12-01 | **Geslaagd** |
| **P2 Reliability Hardening Fase 1** | 2026-12-01 | **Formeel afgesloten** |

Deploy-referentie: `95116cb` (`main`).

## Advies GO/NO-GO

| Besluit | Advies |
|---------|--------|
| **P2 Fase 1 afsluiten** | **GO — uitgevoerd** |
| **Start ontwikkelfase Outreach & Communication** | **GO** (voorwaardelijk: P2-RES-01 op backlog) |

---

## Vervolg (geen implementatie zonder GO)

- Optioneel P2 Fase 2: transactionele bulk (RPC) of versterkte observability.
- Outreach & Communication: aparte acceptatiecriteria en deploy-GO.