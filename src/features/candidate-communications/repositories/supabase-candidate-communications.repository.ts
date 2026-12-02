import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type {
  CandidateCommunication,
  CandidateCommunicationEventMetadata,
  CandidateCommunicationEventType,
} from "@/features/candidate-communications/domain/types";
import type {
  CandidateCommunicationsRepository,
  CreateCandidateCommunicationInput,
  UpdateCandidateCommunicationInput,
} from "@/features/candidate-communications/repositories/candidate-communications.repository";
import { CandidateCommunicationsRepositoryError } from "@/features/candidate-communications/repositories/candidate-communications.repository";

type CommunicationRow = {
  id: string;
  organization_id: string;
  candidate_id: string;
  vacancy_id: string | null;
  pipeline_entry_id: string | null;
  channel: CandidateCommunication["channel"];
  delivery_status: CandidateCommunication["deliveryStatus"];
  subject: string;
  body_text: string;
  recipient_email: string | null;
  outreach_message_id: string | null;
  failure_code: string | null;
  idempotency_key: string | null;
  created_by: string;
  approved_by: string | null;
  approved_at: string | null;
  sent_at: string | null;
  failed_at: string | null;
  created_at: string;
  updated_at: string;
};

function mapRow(row: CommunicationRow): CandidateCommunication {
  return {
    id: row.id,
    organizationId: row.organization_id,
    candidateId: row.candidate_id,
    vacancyId: row.vacancy_id,
    pipelineEntryId: row.pipeline_entry_id,
    channel: row.channel,
    deliveryStatus: row.delivery_status,
    subject: row.subject,
    bodyText: row.body_text,
    recipientEmail: row.recipient_email,
    outreachMessageId: row.outreach_message_id,
    failureCode: row.failure_code,
    idempotencyKey: row.idempotency_key,
    createdBy: row.created_by,
    approvedBy: row.approved_by,
    approvedAt: row.approved_at,
    sentAt: row.sent_at,
    failedAt: row.failed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createSupabaseCandidateCommunicationsRepository(
  client: SupabaseClient,
): CandidateCommunicationsRepository {
  return {
    async findById(organizationId, id) {
      const { data, error } = await client
        .from("candidate_communications" as never)
        .select("*")
        .eq("organization_id", organizationId)
        .eq("id", id)
        .maybeSingle();

      if (error) {
        throw new CandidateCommunicationsRepositoryError(error.message, "database");
      }
      return data ? mapRow(data as CommunicationRow) : null;
    },

    async listByCandidate(organizationId, candidateId, options) {
      const limit = Math.min(options?.limit ?? 50, 100);
      let query = client
        .from("candidate_communications" as never)
        .select("*")
        .eq("organization_id", organizationId)
        .eq("candidate_id", candidateId)
        .order("created_at", { ascending: false })
        .limit(limit);

      if (options?.vacancyId) {
        query = query.eq("vacancy_id", options.vacancyId);
      }

      const { data, error } = await query;
      if (error) {
        throw new CandidateCommunicationsRepositoryError(error.message, "database");
      }
      return (data ?? []).map((row) => mapRow(row as CommunicationRow));
    },

    async create(input) {
      const row = {
        organization_id: input.organizationId,
        candidate_id: input.candidateId,
        vacancy_id: input.vacancyId,
        pipeline_entry_id: input.pipelineEntryId,
        channel: input.channel,
        delivery_status: "concept" as const,
        subject: input.subject,
        body_text: input.bodyText,
        recipient_email: input.recipientEmail,
        idempotency_key: input.idempotencyKey,
        created_by: input.createdBy,
      };

      const { data, error } = await client
        .from("candidate_communications" as never)
        .insert(row as never)
        .select("*")
        .single();

      if (error) {
        if (error.code === "23505") {
          throw new CandidateCommunicationsRepositoryError(
            "Er bestaat al een open concept voor dit kanaal.",
            "conflict",
          );
        }
        throw new CandidateCommunicationsRepositoryError(error.message, "database");
      }
      return mapRow(data as CommunicationRow);
    },

    async update(organizationId, id, patch) {
      const dbPatch: Record<string, unknown> = {};
      if (patch.subject !== undefined) dbPatch.subject = patch.subject;
      if (patch.bodyText !== undefined) dbPatch.body_text = patch.bodyText;
      if (patch.recipientEmail !== undefined) dbPatch.recipient_email = patch.recipientEmail;

      const { data, error } = await client
        .from("candidate_communications" as never)
        .update(dbPatch as never)
        .eq("organization_id", organizationId)
        .eq("id", id)
        .select("*")
        .single();

      if (error) {
        throw new CandidateCommunicationsRepositoryError(error.message, "database");
      }
      if (!data) {
        throw new CandidateCommunicationsRepositoryError("Communicatie niet gevonden", "not_found");
      }
      return mapRow(data as CommunicationRow);
    },

    async markManualSent(communicationId) {
      const { data, error } = await client.rpc(
        "mark_candidate_communication_manual_sent",
        { p_communication_id: communicationId } as never,
      );
      if (error) {
        throw new CandidateCommunicationsRepositoryError(error.message, "database");
      }
      if (!data) {
        throw new CandidateCommunicationsRepositoryError("Communicatie niet gevonden", "not_found");
      }
      return mapRow(data as CommunicationRow);
    },

    async linkProviderSent(communicationId, outreachMessageId) {
      const { data, error } = await client.rpc(
        "link_candidate_communication_provider_sent",
        {
          p_communication_id: communicationId,
          p_outreach_message_id: outreachMessageId,
        } as never,
      );
      if (error) {
        throw new CandidateCommunicationsRepositoryError(error.message, "database");
      }
      if (!data) {
        throw new CandidateCommunicationsRepositoryError("Communicatie niet gevonden", "not_found");
      }
      return mapRow(data as CommunicationRow);
    },

    async cancelConcept(communicationId) {
      const { data, error } = await client.rpc(
        "cancel_candidate_communication_concept",
        { p_communication_id: communicationId } as never,
      );
      if (error) {
        throw new CandidateCommunicationsRepositoryError(error.message, "database");
      }
      if (!data) {
        throw new CandidateCommunicationsRepositoryError("Communicatie niet gevonden", "not_found");
      }
      return mapRow(data as CommunicationRow);
    },

    async isEmailSuppressed(organizationId, email) {
      const normalized = email.trim().toLowerCase();
      const { data, error } = await client
        .from("outreach_suppressions" as never)
        .select("id")
        .eq("organization_id", organizationId)
        .ilike("email", normalized)
        .limit(1)
        .maybeSingle();

      if (error) {
        throw new CandidateCommunicationsRepositoryError(error.message, "database");
      }
      return Boolean(data);
    },

    async candidateInOrganization(organizationId, candidateId) {
      const { data, error } = await client
        .from("candidates" as never)
        .select("id")
        .eq("organization_id", organizationId)
        .eq("id", candidateId)
        .maybeSingle();

      if (error) {
        throw new CandidateCommunicationsRepositoryError(error.message, "database");
      }
      return Boolean(data);
    },

    async vacancyInOrganization(organizationId, vacancyId) {
      const { data, error } = await client
        .from("vacancies" as never)
        .select("id")
        .eq("organization_id", organizationId)
        .eq("id", vacancyId)
        .maybeSingle();

      if (error) {
        throw new CandidateCommunicationsRepositoryError(error.message, "database");
      }
      return Boolean(data);
    },

    async pipelineEntryMatches(organizationId, pipelineEntryId, candidateId, vacancyId) {
      const { data, error } = await client
        .from("pipeline_entries" as never)
        .select("id, candidate_id, vacancy_id")
        .eq("id", pipelineEntryId)
        .maybeSingle();

      if (error) {
        throw new CandidateCommunicationsRepositoryError(error.message, "database");
      }
      if (!data) return false;

      const row = data as { id: string; candidate_id: string; vacancy_id: string };
      if (row.candidate_id !== candidateId || row.vacancy_id !== vacancyId) {
        return false;
      }

      const vacancyOk = await this.vacancyInOrganization(organizationId, vacancyId);
      return vacancyOk;
    },

    async getOutreachMessageStatus(organizationId, outreachMessageId) {
      const { data, error } = await client
        .from("outreach_messages" as never)
        .select("status, sent_at")
        .eq("organization_id", organizationId)
        .eq("id", outreachMessageId)
        .maybeSingle();

      if (error) {
        throw new CandidateCommunicationsRepositoryError(error.message, "database");
      }
      if (!data) return null;
      const row = data as { status: string; sent_at: string | null };
      return { status: row.status, sentAt: row.sent_at };
    },

    async appendEvent(input) {
      const row = {
        organization_id: input.organizationId,
        candidate_communication_id: input.candidateCommunicationId,
        event_type: input.eventType,
        metadata: input.metadata as Record<string, unknown>,
        created_by: input.createdBy,
      };

      const { error } = await client
        .from("candidate_communication_events" as never)
        .insert(row as never);

      if (error) {
        throw new CandidateCommunicationsRepositoryError(error.message, "database");
      }
    },
  };
}