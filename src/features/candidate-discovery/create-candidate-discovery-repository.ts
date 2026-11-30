import "server-only";

import { SupabaseCandidateDiscoveryRepository } from "@/features/candidate-discovery/repositories/supabase-candidate-discovery.repository";
import type { SupabaseClient } from "@supabase/supabase-js";

import type { CandidateDiscoveryRepository } from "@/features/candidate-discovery/repositories/candidate-discovery.repository";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

export async function createCandidateDiscoveryRepository(
  client?: SupabaseClient<Database>,
): Promise<CandidateDiscoveryRepository> {
  const resolved = client ?? (await createClient());
  return new SupabaseCandidateDiscoveryRepository(resolved);
}