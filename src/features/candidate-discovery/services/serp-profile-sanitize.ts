const RECRUITMENT_ROLE =
  /\b(recruit|talent acquisition|werving|inhouse recruiter|corporate recruiter|hr business partner|human resources)\b/i;
const CORPORATE_ALONE = /\bcorporate\b/i;

/** Verwijdert alleen artefacten uit brontekst (bv. "9Corporate" → "Corporate") als het patroon dat toelaat. */
export function sanitizeRoleFromSerp(role: string | null, serpTitle: string): string | null {
  if (!role) return null;
  let value = role.trim();

  const digitGlued = value.match(/^(\d+)([A-Za-zÀ-ÿ].+)$/);
  if (digitGlued) {
    const rest = digitGlued[2]!;
    const titleHasGlued = serpTitle.replace(/\s+/g, "").toLowerCase().includes(digitGlued[0]! + rest.slice(0, 8).toLowerCase());
    const titleHasSpaced =
      serpTitle.toLowerCase().includes(`${digitGlued[0]} ${rest}`.toLowerCase())
      || serpTitle.toLowerCase().includes(rest.toLowerCase());
    if (titleHasGlued || titleHasSpaced) {
      value = rest.trim();
    }
  }

  return value.length >= 2 ? value.slice(0, 200) : null;
}

export function isCorporateWithoutRecruitmentRole(role: string | null, serpBlob: string): boolean {
  const blob = `${role ?? ""} ${serpBlob}`.toLowerCase();
  if (!CORPORATE_ALONE.test(blob)) return false;
  return !RECRUITMENT_ROLE.test(blob);
}