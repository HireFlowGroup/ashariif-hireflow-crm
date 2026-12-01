# P2-RES-01 — Bulk vacaturekoppeling zonder database-transactie

**Status:** Open (backlog)  
**Prioriteit:** P2  
**Geregistreerd:** 2026-12-01  
**Gerelateerde release:** P2 Fase 1 (`95116cb`)

## Risico

Bij bulk `POST /api/vacancies/{vacancyId}/candidates` worden kandidaten **sequentieel** verwerkt zonder omvattende database-transactie. Als een latere kandidaat faalt, kunnen eerdere `pipeline_entries`-inserts **al gecommit** zijn.

## Impact

| Gebied | Impact |
|--------|--------|
| Productiegebruik | Medium — gedeeltelijke bulk is **transparant** via `linked`, `failed[]` en HTTP 201/422 |
| Data-integriteit | Medium — geen rollback van eerdere inserts in dezelfde request |
| Gebruikersverwachting | Laag na P2-011/012 — UI rapporteert partial success |

## Huidige mitigatie (Fase 1)

- API-response: `{ linked, alreadyLinked, failed[] }`
- HTTP: `httpStatusForLinkCandidatesResult` (409 / 422 / 201)
- UI: geen sluiten bij `linked === 0`; partial messaging
- Handmatige acceptatie prod: geslaagd (incl. bulk 25)

## Voorgestelde oplossing

1. **Optie A (aanbevolen):** Supabase RPC `link_candidates_to_vancy_bulk` met `BEGIN … COMMIT` (één migratie, expliciete GO).
2. **Optie B:** Application-level compensatie: bij `failed.length > 0` na partial success optionele `compensate` flag (complex, niet voor MVP).
3. **Optie C:** Documentatie + harde limiet batch-grootte + idempotente herhaalde requests.

## Acceptatiecriteria (bij implementatie)

- Bulk N met 1 failure: ofwel **0** rijen (rollback), ofwel expliciet gedocumenteerde partial mode met immutable audit log.
- Geen regressie op dubbele-link 409 en org-isolatie.
- Tests: integration mock of RPC contract test.

## Niet in scope zonder aparte GO

- Databasemigratie op productie
- Wijziging sourcing/match intelligence