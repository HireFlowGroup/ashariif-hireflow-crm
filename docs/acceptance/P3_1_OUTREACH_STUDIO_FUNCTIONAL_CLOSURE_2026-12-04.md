# P3.1 AI Outreach Studio — functionele afsluiting (staging)

**Status:** `FUNCTIONAL STAGING COMPLETE WITH OPEN ITEMS — PRODUCTION NOT APPROVED`

| Veld | Waarde |
|------|--------|
| Branch | `feat/p3-1-outreach-studio` |
| Laatste staging commit | `16ce6817f7ba4001ef11428ef7bd94cfd8c52cbf` |
| Preview (Vercel) | https://hireflow-ai-git-feat-p3-1-outreach-studio-hireflowgroup1.vercel.app |
| Staging Supabase | `vcmegbghsaqagikfxces` (HireFlow-Candidate-Discovery-Test) |
| Productie Supabase | `vnfobdwojldjrfpbgvvv` — **niet goedgekeurd / niet gedeployed voor P3.1** |
| Datum acceptatie | 2026-12-04 |
| LLM in preview | **Uit** (`mock` / template-only; `OUTREACH_STUDIO_ALLOW_LLM` niet actief) |

---

## 1. Gerealiseerde functionaliteit (P3.0 + P3.1)

### P3.0 — Candidate communications foundation (branch)

- Tabel `candidate_communications` + events; delivery modes: concept, manual_sent, provider_sent.
- RLS tenant-isolatie; partial unique index **één open concept** per (org, candidate, vacancy, channel).
- RPC: `mark_candidate_communication_manual_sent`, provider link, cancel concept.
- API: list/create/PATCH; geen automatische verzending.

### P3.1 — AI Outreach Studio (recruitment outreach)

- Route `/outreach/studio`; kandidaat + vacature context; mock/template-generatie.
- Opslaan, bewerken (PATCH), kopiëren; communicatiehistorie per kandidaat/vacature-filter.
- **Draft lifecycle** (`bb3c11e`): klikbare historie, deep link `communicationId`, refresh-hydratatie, UPDATE i.p.v. dubbele POST, handmatig verzonden vanuit heropend concept, read-only verzonden rijen, dirty guards, waarschuwing bij open concept + genereren, Engelstalige afsluiting, provider-label na generate (Template mock).
- **Context switching** (`16ce681`): geen stale GET na kandidaatwissel; URL/state-sync via `useSearchParams`; generation guards op communicatie/historie/context loads; neutraal provider-label voor opgeslagen concepten zonder opgeslagen provider-metadata.

---

## 2. Bevestigde acceptatieresultaten (handmatig, staging preview)

Uitgevoerd door operator op preview gekoppeld aan staging-DB (na draft lifecycle + context-switch deploys).

| # | Scenario | Resultaat |
|---|----------|-----------|
| 1 | Mock genereren + opslaan als concept | **PASS** |
| 2 | Concept bewerken + PATCH opslaan | **PASS** |
| 3 | Refresh / `communicationId` in URL — editor herstelt concept | **PASS** |
| 4 | Handmatig verzonden registreren (geen echte send) | **PASS** |
| 5 | Nieuw concept na manual_sent | **PASS** |
| 6 | Tweede open concept geblokkeerd (409 / melding) | **PASS** |
| 7 | Dirty guard — annuleren behoudt tekst | **PASS** |
| 8 | Dirty guard — bevestigen wist niet-opgeslagen wijzigingen | **PASS** |
| 9 | Kandidaatwissel Alex → Sam — geen onterechte «Communicatie niet gevonden» | **PASS** |
| 10 | Terug naar Alex — oorspronkelijk concept correct | **PASS** |
| 11 | Engelstalige afsluiting (`[Your name / HireFlow]`) | **PASS** |
| 12 | Provider na **generate** in sessie: Template (mock) | **PASS** |
| 13 | Provider na **heropenen opgeslagen concept** — laatste providerstatus-test | **OPEN** (zie §4) |

---

## 3. Commits op branch (functionele P3.1-lijn)

| SHA | Onderwerp |
|-----|-----------|
| `bb3c11e` | Draft lifecycle + communication history |
| `16ce681` | Stale communication loads on candidate switch |

Eerdere P3-commits op dezelfde branch (foundation, integrity, studio MVP) blijven basis; zie `git log feat/p3-1-outreach-studio`.

---

## 4. Bekende beperkingen & open items

### 4.1 Providerstatus (acceptatie OPEN)

- **Opgeslagen concepten** bewaren geen `generation_provider` in de database (bewuste P3.1-scope).
- UI toont **«Opgeslagen concept (bron onbekend)»** na heropenen — niet «Template (mock)».
- Acceptatie-item 13 niet als volledige PASS gesigneerd; functioneel geen blocker voor concept-CRUD of verzending-registratie.

**Vervolg (aparte GO):** optionele kolom/metadata + migratie, of expliciete acceptatie van neutraal label.

### 4.2 LLM-integratie

- Generatie is **deterministische template** (`provider: mock`); echte LLM is **niet** geïmplementeerd.
- `isOutreachStudioLlmEnabled()` blijft effectief uit.
- **Vervolgfase:** LLM-pad, prompts, rate limits, provider-label «AI-model (LLM)», env-governance — **aparte GO**.

### 4.3 Locale / toon

- Niet persistent op `candidate_communications`; bij heropenen alleen UI-defaults voor nieuwe generaties (gelabeld in UI).

### 4.4 CI — query-builder test

- `candidate-discovery-query-builder.service.test.ts`: verwacht ≤3 queries, implementatie levert 6.
- **Pre-existing** op branch; faalt vóór P3.1-wijzigingen (baseline bevestigd).
- Backlog: `docs/backlog/P3-OUT-01-sourcing-vitest-query-count.md`.

### 4.5 Overige geparkeerde werkstromen

- Phase **4B** migration history (staging) — geparkeerd, niet onderdeel van P3.1-closure.
- Phase **4C** seed SQL — voorbereid; uitvoering apart GO.

---

## 5. Productieblocker — databasebeveiliging

**Status:** **PRODUCTION NOT APPROVED**

`authenticated` heeft column-level `UPDATE` op `subject`, `body_text`, `recipient_email` voor `candidate_communications`. De app-API weigert wijzigingen op verzonden rijen; **directe PostgREST/Supabase-client** kan binnen tenant nog steeds verzonden **inhoud** wijzigen (trigger blokkeert status, niet body bij `manual_sent` / `provider_sent`).

**Vereist vóór productie-go:** minimale trigger-uitbreiding (concept-only body edits) — ontwerp in pre-commit gate; **aparte GO**, geen uitvoering in deze fase.

---

## 6. Wat expliciet niet is goedgekeurd

- Merge naar `main` / productie-Vercel deploy.
- Automatische e-mail/LinkedIn-verzending.
- Productie Supabase (`vnfobdwojldjrfpbgvvv`) voor P3.1-validatie.
- Wijziging RLS/GRANT zonder onderbouwing en GO.

---

## 7. Aanbevolen volgende stappen (alleen na GO)

1. Operator: definitief bevestigen provider-test (accept of backlog UX-copy).
2. Optioneel: trigger-migratie verzonden-body protectie (staging eerst).
3. P3-OUT-01: query-builder test alignen.
4. LLM-fase scoping + implementatie.
5. Productie-release checklist: main merge, prod env, migraties, security sign-off.

---

## 8. Referenties

- Staging runbook: `docs/acceptance/P3_PREVIEW_STAGING_RUNBOOK.md`
- Backlog query test: `docs/backlog/P3-OUT-01-sourcing-vitest-query-count.md`
- Roadmap: `docs/ROADMAP.md` (sectie P3 Outreach)