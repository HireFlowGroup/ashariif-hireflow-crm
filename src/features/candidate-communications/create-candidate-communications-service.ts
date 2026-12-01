import "server-only";

import { createClient } from "@/lib/supabase/server";
import { createSupabaseCandidateCommunicationsRepository } from "@/features/candidate-communications/repositories/supabase-candidate-communications.repository";
import { CandidateCommunicationsService } from "@/features/candidate-communications/services/candidate-communications.service";
import type { SupabaseClient } from "@supabase/supabase-js";

export async function createCandidateCommunicationsService(): Promise<CandidateCommunicationsService> {
  const client = await createClient();
  return createCandidateCommunicationsServiceFromClient(client);
}

export function createCandidateCommunicationsServiceFromClient(
  client: SupabaseClient,
): CandidateCommunicationsService {
  const repository = createSupabaseCandidateCommunicationsRepository(client);
  return new CandidateCommunicationsService(repository);
}