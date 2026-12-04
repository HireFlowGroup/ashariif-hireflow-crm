# ROADMAP.md

# HireFlow AI Roadmap

## Sprint AI-01

-   AI-chat
-   Streaming
-   Gesprekken opslaan

## Sprint AI-02

-   Tool calling
-   Companies
-   Tasks

## Sprint AI-03

-   CRM uitbreiden
-   Contactpersonen
-   Pipeline

## Sprint AI-04

-   CV-upload
-   Vacatureanalyse
-   Matching

## Sprint AI-05

-   Sales Agent
-   Acquisitie
-   Lead scoring

## Sprint AI-06

-   Recruiter Agent
-   Interviewvoorstellen
-   Shortlists

## Sprint AI-07

-   Research Agent
-   Bedrijfsverrijking
-   Marktanalyse

## Sprint AI-08

-   E-mail
-   Agenda
-   Automatiseringen

## Sprint AI-09

-   Analytics
-   KPI-dashboard
-   AI-rapportages

## Sprint AI-10

-   Productieoptimalisatie
-   Performance
-   Security audit

---

## P3 — Recruitment outreach & candidate communications

### P3.0 — Foundation (`feat/p3-1-outreach-studio`)

-   [x] `candidate_communications` + events, RLS, RPC status transitions
-   [x] API create / list / PATCH / manual-sent (geen auto-send)

### P3.1 — AI Outreach Studio

**Status (2026-12-04):** `FUNCTIONAL STAGING COMPLETE WITH OPEN ITEMS — PRODUCTION NOT APPROVED`  
**Staging commit:** `16ce681` — preview: `hireflow-ai-git-feat-p3-1-outreach-studio-hireflowgroup1.vercel.app`

-   [x] Studio UI `/outreach/studio`, mock/template-generatie (LLM uit)
-   [x] Draft lifecycle: historie, GET/PATCH, refresh, manual_sent, duplicate open-concept guard
-   [x] Context switching: stale-request guards, URL sync
-   [ ] Provider-metadata persistent (optioneel) — acceptatie-item open
-   [ ] **Productie:** DB hardening verzonden-body (blocker)
-   [ ] **CI:** P3-OUT-01 query-builder vitest (pre-existing failure)
-   [ ] **Vervolg:** echte LLM-integratie (aparte fase / GO)

**Acceptatierapport:** `docs/acceptance/P3_1_OUTREACH_STUDIO_FUNCTIONAL_CLOSURE_2026-12-04.md`
