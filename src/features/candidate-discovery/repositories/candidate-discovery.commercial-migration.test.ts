import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const scalePath = join(
  process.cwd(),
  "supabase/migrations/20251130101500_candidate_discovery_commercial_scale.sql",
);
const linkedinPath = join(
  process.cwd(),
  "supabase/migrations/20251127120000_candidates_linkedin_url.sql",
);

describe("candidate discovery commercial migrations", () => {
  it("raises proposal rank cap and adds employer fields", () => {
    const sql = readFileSync(scalePath, "utf8");
    expect(sql).toContain("rank <= 50");
    expect(sql).toContain("current_employer");
    expect(sql).toContain("relevant_experience");
  });

  it("defines linkedin_url dedupe on candidates", () => {
    const sql = readFileSync(linkedinPath, "utf8");
    expect(sql).toContain("linkedin_url");
    expect(sql).toContain("candidates_org_linkedin_url_uidx");
  });
});