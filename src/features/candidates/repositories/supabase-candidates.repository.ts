import type { SupabaseClient } from "@supabase/supabase-js";

import type {
  Candidate,
  CandidateCrmListItem,
  CandidateDetailView,
  CandidateId,
  CandidateVacancyLink,
  CreateCandidateFromDiscoveryInput,
  ListCandidatesInput,
  ListCandidatesResult,
} from "@/features/candidates/domain";
import { parseMatchMetricsFromRationale } from "@/features/candidates/domain/match-metrics";
import type { RecruitmentStatus } from "@/features/candidates/domain/recruitment-status";
import type { VacancyPipelineStage } from "@/features/candidates/domain/vacancy-pipeline-stage";
import {
  linkExistingCandidateToVacancy,
  setVacancyPipelineStage,
} from "@/features/candidates/services/vacancy-pipeline.service";
import {
  mapPipelineRowsToVacancyLinks,
  UNAVAILABLE_VACANCY_TITLE,
} from "@/features/candidates/services/pipeline-vacancy-join";
import {
  buildCandidateInsertFromDiscovery,
  mapCandidateRowToDomain,
} from "@/features/candidates/repositories/candidate.mapper";
import { normalizeLinkedInProfileUrl } from "@/features/candidate-discovery/services/linkedin-profile-url.validator";
import type { CandidatesRepository } from "@/features/candidates/repositories/candidates.repository";
import { CandidatesRepositoryError } from "@/features/candidates/repositories/errors";
import type { Database } from "@/types/database";

export class SupabaseCandidatesRepository implements CandidatesRepository {
  constructor(private readonly client: SupabaseClient<Database>) {}

  async getById(organizationId: string, candidateId: CandidateId): Promise<Candidate | null> {
    const { data, error } = await this.client
      .from("candidates")
      .select("*")
      .eq("organization_id", organizationId)
      .eq("id", candidateId)
      .maybeSingle();

    if (error) {
      throw new CandidatesRepositoryError("Kandidaat kon niet worden opgehaald.");
    }

    return data ? mapCandidateRowToDomain(data) : null;
  }

  async list(organizationId: string, input: ListCandidatesInput): Promise<ListCandidatesResult> {
    const limit = input.limit ?? 50;
    const offset = input.offset ?? 0;

    let query = this.client
      .from("candidates")
      .select("*", { count: "exact" })
      .eq("organization_id", organizationId)
      .order("updated_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (input.status) {
      query = query.eq("status", input.status);
    }

    const { data, error, count } = await query;

    if (error) {
      throw new CandidatesRepositoryError("Kandidaten konden niet worden opgehaald.");
    }

    return {
      candidates: (data ?? []).map(mapCandidateRowToDomain),
      total: count ?? 0,
    };
  }

  async findByLinkedInUrl(organizationId: string, linkedinUrl: string): Promise<Candidate | null> {
    const normalized = normalizeLinkedInProfileUrl(linkedinUrl);
    if (!normalized.ok) return null;

    const { data, error } = await this.client
      .from("candidates")
      .select("*")
      .eq("organization_id", organizationId)
      .eq("linkedin_url", normalized.value.normalizedUrl)
      .maybeSingle();

    if (error?.message?.includes("linkedin_url")) {
      return null;
    }
    if (error) {
      throw new CandidatesRepositoryError("Kandidaat kon niet worden opgezocht op LinkedIn-URL.");
    }

    return data ? mapCandidateRowToDomain(data) : null;
  }

  async createFromDiscovery(
    organizationId: string,
    userId: string,
    input: CreateCandidateFromDiscoveryInput,
  ): Promise<Candidate> {
    const row = buildCandidateInsertFromDiscovery({
      organizationId,
      ownerId: userId,
      proposal: {
        firstName: input.proposal.firstName,
        lastName: input.proposal.lastName,
        candidateCurrentRole: input.proposal.candidateCurrentRole,
        currentEmployer: input.proposal.currentEmployer,
        location: input.proposal.location,
        summary: input.proposal.summary,
        skills: input.proposal.skills,
        experienceYears: input.proposal.experienceYears,
        linkedinUrl: input.proposal.linkedinUrl,
        sourceProvider: input.proposal.sourceProvider,
        matchScore: input.proposal.matchScore,
        matchTier: input.proposal.matchTier,
      },
    });

    const baseInsert = {
      organization_id: row.organization_id,
      first_name: row.first_name,
      last_name: row.last_name,
      email: row.email,
      phone: row.phone,
      source: row.source,
      status: row.status,
      candidate_current_role: row.candidate_current_role,
      location: row.location,
      summary: row.summary,
      skills: row.skills,
      experience_years: row.experience_years,
      owner_id: row.owner_id,
    };

    const crmFields = {
      current_employer: (row as { current_employer?: string | null }).current_employer ?? null,
      sourcing_match_score: (row as { sourcing_match_score?: number | null }).sourcing_match_score ?? null,
      sourcing_match_tier: (row as { sourcing_match_tier?: string | null }).sourcing_match_tier ?? null,
      recruitment_status: "new",
      notes: null,
    };

    let { data, error } = await this.client
      .from("candidates")
      .insert({ ...baseInsert, ...crmFields, linkedin_url: row.linkedin_url } as never)
      .select("*")
      .single();

    if (error?.message?.includes("linkedin_url") || error?.message?.includes("sourcing_") || error?.message?.includes("recruitment_status")) {
      ({ data, error } = await this.client
        .from("candidates")
        .insert({ ...baseInsert, linkedin_url: row.linkedin_url } as never)
        .select("*")
        .single());
    }
    if (error?.message?.includes("linkedin_url")) {
      ({ data, error } = await this.client
        .from("candidates")
        .insert(baseInsert as never)
        .select("*")
        .single());
    }

    if (error) {
      throw new CandidatesRepositoryError("Kandidaat kon niet worden aangemaakt.");
    }
    if (!data) {
      throw new CandidatesRepositoryError("Kandidaat kon niet worden aangemaakt.");
    }

    return mapCandidateRowToDomain(data);
  }

  async bulkUpdateRecruitmentStatus(
    organizationId: string,
    candidateIds: CandidateId[],
    recruitmentStatus: RecruitmentStatus,
  ): Promise<number> {
    if (candidateIds.length === 0) return 0;
    const { data, error } = await this.client
      .from("candidates")
      .update({ recruitment_status: recruitmentStatus, updated_at: new Date().toISOString() } as never)
      .eq("organization_id", organizationId)
      .in("id", candidateIds)
      .select("id");

    if (error?.message?.includes("recruitment_status")) {
      throw new CandidatesRepositoryError(
        "Status kon niet worden bijgewerkt. Voer optioneel de proposed/archived migratie uit.",
      );
    }
    if (error) throw new CandidatesRepositoryError("Bulk status update mislukt.");
    return data?.length ?? 0;
  }

  async updateVacancyPipelineStage(
    organizationId: string,
    vacancyId: string,
    candidateId: CandidateId,
    pipelineStage: VacancyPipelineStage,
  ): Promise<boolean> {
    return setVacancyPipelineStage(this.client, {
      organizationId,
      vacancyId,
      candidateId,
    }, pipelineStage);
  }

  async bulkUpdateVacancyPipelineStage(
    organizationId: string,
    vacancyId: string,
    candidateIds: CandidateId[],
    pipelineStage: VacancyPipelineStage,
  ): Promise<number> {
    let updated = 0;
    for (const candidateId of candidateIds) {
      const ok = await this.updateVacancyPipelineStage(
        organizationId,
        vacancyId,
        candidateId,
        pipelineStage,
      );
      if (ok) updated += 1;
    }
    return updated;
  }

  async listCrm(
    organizationId: string,
    input: { vacancyId?: string; limit?: number; offset?: number; savedOnly?: boolean },
  ): Promise<{ items: CandidateCrmListItem[]; total: number }> {
    const limit = input.limit ?? 100;
    const offset = input.offset ?? 0;

    if (input.vacancyId) {
      const { data: pipelineRows, error, count } = await this.client
        .from("pipeline_entries")
        .select("candidate_id, vacancy_id, stage, created_at", { count: "exact" })
        .eq("organization_id", organizationId)
        .eq("vacancy_id", input.vacancyId)
        .order("created_at", { ascending: false })
        .range(offset, offset + limit - 1);

      if (error) {
        throw new CandidatesRepositoryError("Vacature-kandidaten konden niet worden opgehaald.");
      }

      const candidateIds = [...new Set((pipelineRows ?? []).map((row) => row.candidate_id as string))];
      const { data: vacancyRow } = await this.client
        .from("vacancies")
        .select("id, title, location")
        .eq("organization_id", organizationId)
        .eq("id", input.vacancyId)
        .maybeSingle();

      const vacancyLinkCountByCandidate = new Map<string, number>();
      if (candidateIds.length > 0) {
        const { data: allLinks } = await this.client
          .from("pipeline_entries")
          .select("candidate_id")
          .eq("organization_id", organizationId)
          .in("candidate_id", candidateIds);
        for (const link of allLinks ?? []) {
          const cid = link.candidate_id as string;
          vacancyLinkCountByCandidate.set(cid, (vacancyLinkCountByCandidate.get(cid) ?? 0) + 1);
        }
      }

      const candidateMap = new Map<string, ReturnType<typeof mapCandidateRowToDomain>>();
      if (candidateIds.length > 0) {
        const { data: candidateRows } = await this.client
          .from("candidates")
          .select("*")
          .eq("organization_id", organizationId)
          .in("id", candidateIds);
        for (const row of candidateRows ?? []) {
          candidateMap.set(row.id as string, mapCandidateRowToDomain(row as never));
        }
      }

      const primaryVacancyBase = vacancyRow
        ? {
            vacancyId: vacancyRow.id as string,
            vacancyTitle: vacancyRow.title as string,
            vacancyLocation: (vacancyRow.location as string | null) ?? null,
          }
        : null;

      const items: CandidateCrmListItem[] = (pipelineRows ?? [])
        .map((row) => {
          const domain = candidateMap.get(row.candidate_id as string);
          if (!domain) return null;
          return {
            ...domain,
            vacancyLinkCount: vacancyLinkCountByCandidate.get(domain.id) ?? 1,
            primaryVacancy: primaryVacancyBase
              ? {
                  ...primaryVacancyBase,
                  pipelineStage: row.stage as string,
                  linkedAt: row.created_at as string,
                }
              : null,
          };
        })
        .filter((row): row is CandidateCrmListItem => row !== null);

      return { items, total: count ?? items.length };
    }

    let query = this.client
      .from("candidates")
      .select("*", { count: "exact" })
      .eq("organization_id", organizationId)
      .order("updated_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (input.savedOnly) {
      query = query.ilike("source", "linkedin_xray%");
    }

    const { data: candidates, error, count } = await query;
    if (error) {
      throw new CandidatesRepositoryError("Kandidaten konden niet worden opgehaald.");
    }

    const ids = (candidates ?? []).map((c) => c.id);
    const pipelineByCandidate = new Map<string, CandidateVacancyLink>();
    const vacancyLinkCountByCandidate = new Map<string, number>();

    if (ids.length > 0) {
      const { data: pipelines } = await this.client
        .from("pipeline_entries")
        .select("candidate_id, vacancy_id, stage, created_at")
        .eq("organization_id", organizationId)
        .in("candidate_id", ids)
        .order("created_at", { ascending: false });

      const vacancyIds = [...new Set((pipelines ?? []).map((p) => p.vacancy_id as string))];
      const vacancyMap = new Map<string, { id: string; title: string; location: string | null }>();
      if (vacancyIds.length > 0) {
        const { data: vacancyRows, error: vacancyLookupError } = await this.client
          .from("vacancies")
          .select("id, title, location")
          .eq("organization_id", organizationId)
          .in("id", vacancyIds);
        if (vacancyLookupError) {
          throw new CandidatesRepositoryError("Vacatures konden niet worden opgehaald.");
        }
        for (const v of vacancyRows ?? []) {
          vacancyMap.set(v.id as string, {
            id: v.id as string,
            title: v.title as string,
            location: (v.location as string | null) ?? null,
          });
        }
      }

      for (const row of pipelines ?? []) {
        const cid = row.candidate_id as string;
        vacancyLinkCountByCandidate.set(cid, (vacancyLinkCountByCandidate.get(cid) ?? 0) + 1);
        if (pipelineByCandidate.has(cid)) continue;
        const vacancy = vacancyMap.get(row.vacancy_id as string);
        pipelineByCandidate.set(
          cid,
          vacancy
            ? {
                vacancyId: vacancy.id,
                vacancyTitle: vacancy.title,
                vacancyLocation: vacancy.location,
                pipelineStage: row.stage as string,
                linkedAt: row.created_at as string,
                vacancyUnavailable: false,
              }
            : {
                vacancyId: row.vacancy_id as string,
                vacancyTitle: UNAVAILABLE_VACANCY_TITLE,
                vacancyLocation: null,
                pipelineStage: row.stage as string,
                linkedAt: row.created_at as string,
                vacancyUnavailable: true,
              },
        );
      }
    }

    const items = (candidates ?? []).map((row) => {
      const domain = mapCandidateRowToDomain(row as never);
      return {
        ...domain,
        primaryVacancy: pipelineByCandidate.get(domain.id) ?? null,
        vacancyLinkCount: vacancyLinkCountByCandidate.get(domain.id) ?? 0,
      };
    });

    return { items, total: count ?? items.length };
  }

  async updateCrmFields(
    organizationId: string,
    candidateId: CandidateId,
    patch: { recruitmentStatus?: RecruitmentStatus; notes?: string | null },
  ): Promise<Candidate> {
    const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.recruitmentStatus) payload.recruitment_status = patch.recruitmentStatus;
    if (patch.notes !== undefined) payload.notes = patch.notes;

    let { data, error } = await this.client
      .from("candidates")
      .update(payload as never)
      .eq("organization_id", organizationId)
      .eq("id", candidateId)
      .select("*")
      .maybeSingle();

    if (error?.message?.includes("recruitment_status") || error?.message?.includes("notes")) {
      const { recruitment_status: _r, notes: _n, ...rest } = payload;
      ({ data, error } = await this.client
        .from("candidates")
        .update(rest as never)
        .eq("organization_id", organizationId)
        .eq("id", candidateId)
        .select("*")
        .maybeSingle());
    }

    if (error || !data) {
      throw new CandidatesRepositoryError("Kandidaat kon niet worden bijgewerkt.");
    }
    return mapCandidateRowToDomain(data);
  }

  async getDetail(organizationId: string, candidateId: CandidateId): Promise<CandidateDetailView | null> {
    const candidate = await this.getById(organizationId, candidateId);
    if (!candidate) return null;

    const { data: pipelines } = await this.client
      .from("pipeline_entries")
      .select("vacancy_id, stage, created_at")
      .eq("organization_id", organizationId)
      .eq("candidate_id", candidateId)
      .order("created_at", { ascending: false });

    const vacancyIds = [...new Set((pipelines ?? []).map((p) => p.vacancy_id as string))];
    const vacancyMap = new Map<string, { id: string; title: string; location: string | null }>();
    if (vacancyIds.length > 0) {
      const { data: vacancyRows, error: vacancyLookupError } = await this.client
        .from("vacancies")
        .select("id, title, location")
        .eq("organization_id", organizationId)
        .in("id", vacancyIds);
      if (vacancyLookupError) {
        throw new CandidatesRepositoryError("Vacatures konden niet worden opgehaald.");
      }
      for (const v of vacancyRows ?? []) {
        vacancyMap.set(v.id as string, {
          id: v.id as string,
          title: v.title as string,
          location: (v.location as string | null) ?? null,
        });
      }
    }

    const vacancies = mapPipelineRowsToVacancyLinks(
      (pipelines ?? []).map((row) => ({
        vacancy_id: row.vacancy_id as string,
        stage: row.stage as string,
        created_at: row.created_at as string,
      })),
      vacancyMap,
    );

    const unavailableJoins = vacancies.filter((v) => v.vacancyUnavailable).length;
    if (unavailableJoins > 0) {
      console.warn("[Candidates.getDetail] pipeline-vacancy join incomplete", {
        organizationId,
        candidateId,
        unavailableJoins,
      });
    }

    const proposalsQuery = await this.client
      .from("candidate_discovery_proposals")
      .select(
        "id, vacancy_id, match_score, match_tier, match_rationale, serp_title, linkedin_url, source_provider, source_query, reviewed_at, created_at",
      )
      .eq("organization_id", organizationId)
      .eq("saved_candidate_id", candidateId)
      .order("created_at", { ascending: false });
    let proposals = proposalsQuery.data;
    const proposalsError = proposalsQuery.error;

    if (proposalsError) {
      ({ data: proposals } = await this.client
        .from("candidate_discovery_proposals")
        .select("id, vacancy_id, match_score, match_tier, match_rationale, reviewed_at, created_at")
        .eq("organization_id", organizationId)
        .eq("saved_candidate_id", candidateId)
        .order("created_at", { ascending: false }));
    }

    type ProposalInsightRow = {
      id: string;
      vacancy_id: string;
      match_score: number | null;
      match_tier: string | null;
      match_rationale: unknown;
      serp_title?: string | null;
      linkedin_url?: string | null;
      reviewed_at?: string | null;
    };

    const proposalRows = (proposals ?? []) as unknown as ProposalInsightRow[];
    const discoveryProposalIds = proposalRows.map((p) => p.id);

    const parseRationale = (value: unknown): string[] => {
      if (!Array.isArray(value)) return [];
      return value.filter((line): line is string => typeof line === "string");
    };
    const sourcingInsights = proposalRows.map((p) => {
      const rationale = parseRationale(p.match_rationale);
      const metrics = parseMatchMetricsFromRationale(rationale);
      return {
        proposalId: p.id as string,
        vacancyId: p.vacancy_id as string,
        matchScore: (p.match_score as number | null) ?? null,
        matchTier:
          p.match_tier === "strong_match"
          || p.match_tier === "potential_match"
          || p.match_tier === "needs_review"
            ? (p.match_tier as import("@/features/candidates/domain").CandidateMatchTier)
            : null,
        matchRationale: rationale,
        evidenceConfidence: metrics.evidenceConfidence,
        profileCompleteness: metrics.profileCompleteness,
        sourceProvider: ((p as { source_provider?: string | null }).source_provider as string | null) ?? null,
        sourceQuery: ((p as { source_query?: string | null }).source_query as string | null) ?? null,
        serpTitle: (p.serp_title as string | null) ?? null,
        serpUrl: (p.linkedin_url as string | null) ?? null,
      };
    });

    const activities: CandidateDetailView["activities"] = [
      { at: candidate.createdAt, label: "Kandidaat aangemaakt in CRM" },
      { at: candidate.updatedAt, label: "Profiel bijgewerkt" },
    ];
    for (const p of proposalRows) {
      if (p.reviewed_at) {
        activities.push({ at: p.reviewed_at, label: "Discovery-voorstel opgeslagen" });
      }
    }
    activities.sort((a, b) => (a.at < b.at ? 1 : -1));

    return { candidate, vacancies, discoveryProposalIds, sourcingInsights, activities };
  }

  async linkCandidatesToVacancy(
    organizationId: string,
    vacancyId: string,
    candidateIds: CandidateId[],
    initialStage: VacancyPipelineStage,
  ): Promise<{
    linked: number;
    alreadyLinked: CandidateId[];
    failed: Array<{ candidateId: CandidateId; reason: string }>;
  }> {
    const { data: vacancy, error: vacancyError } = await this.client
      .from("vacancies")
      .select("id, status")
      .eq("organization_id", organizationId)
      .eq("id", vacancyId)
      .maybeSingle();

    if (vacancyError || !vacancy) {
      throw new CandidatesRepositoryError("Vacature niet gevonden.");
    }

    if (vacancy.status !== "open") {
      throw new CandidatesRepositoryError("Alleen open vacatures kunnen gekoppeld worden.");
    }

    let linked = 0;
    const alreadyLinked: CandidateId[] = [];
    const failed: Array<{ candidateId: CandidateId; reason: string }> = [];

    for (const candidateId of candidateIds) {
      const { data: candidate, error: candidateError } = await this.client
        .from("candidates")
        .select("id")
        .eq("organization_id", organizationId)
        .eq("id", candidateId)
        .maybeSingle();

      if (candidateError || !candidate) {
        failed.push({
          candidateId,
          reason: "Kandidaat niet gevonden in deze organisatie.",
        });
        continue;
      }

      try {
        const result = await linkExistingCandidateToVacancy(
          this.client,
          { organizationId, vacancyId, candidateId },
          initialStage,
        );

        if (result.status === "linked") {
          linked += 1;
        } else {
          alreadyLinked.push(candidateId);
        }
      } catch (error) {
        const reason = error instanceof Error ? error.message : "Koppelen mislukt.";
        failed.push({ candidateId, reason });
      }
    }

    return { linked, alreadyLinked, failed };
  }
}
