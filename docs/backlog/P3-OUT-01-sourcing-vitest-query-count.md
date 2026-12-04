# P3-OUT-01 — Sourcing vitest query-count (pre-existing)

**Status:** backlog (niet P3-blocking)  
**Scope:** candidate-discovery query builder tests only — geen sourcing-engine wijziging in P3.

## Observatie

`candidate-discovery-query-builder.service.test.ts` faalt op `feat/p3-1-outreach-studio` **vóór** P3.0 integrity-hardening (stash baseline): verwacht max. 3 queries, krijgt 6.

## Acceptatie (later)

- Test en implementatie aligneren op gewenst query-cap gedrag, of test bijwerken naar actuele productregels.
- Volledige suite groen zonder P3-release te blokkeren (peil op branch na P3.1 closure: **655/656 pass**, 1 fail dit item).

## P3-release

Geen actie in P3 secure staging; sourcing-engine ongewijzigd.