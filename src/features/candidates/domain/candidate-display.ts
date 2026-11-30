export function isPlaceholderCandidateName(firstName: string, lastName: string): boolean {
  const f = firstName.trim().toLowerCase();
  const l = lastName.trim().toLowerCase();
  return f === "onbekend" && l === "onbekend";
}

/** Weergavenaam zonder fictieve invulling; slug alleen als hint uit LinkedIn-URL. */
export function formatCandidateDisplayName(input: {
  firstName: string;
  lastName: string;
  linkedinUrl?: string | null;
}): string {
  if (!isPlaceholderCandidateName(input.firstName, input.lastName)) {
    return `${input.firstName} ${input.lastName}`.trim();
  }
  const fromUrl = parseNameHintsFromLinkedInUrl(input.linkedinUrl ?? null);
  if (fromUrl) {
    return `${fromUrl.firstName} ${fromUrl.lastName} (URL-hint, naam niet bevestigd in SERP)`;
  }
  return "Naam niet bevestigd in bron";
}

export function parseNameHintsFromLinkedInUrl(
  linkedinUrl: string | null,
): { firstName: string; lastName: string } | null {
  if (!linkedinUrl) return null;
  const match = linkedinUrl.match(/linkedin\.com\/in\/([^/?#]+)/i);
  if (!match?.[1]) return null;
  const slug = decodeURIComponent(match[1]).replace(/-\d{3,}$/i, "");
  const parts = slug
    .split(/[-_]+/)
    .map((p) => p.trim())
    .filter((p) => p.length > 1 && !/^\d+$/.test(p));
  if (parts.length < 2) return null;
  if (parts.some((p) => /^(only|role|recruiter|corporate|developer|engineer)$/i.test(p))) return null;

  const capitalize = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  return {
    firstName: capitalize(parts[0]!),
    lastName: parts.slice(1).map(capitalize).join(" "),
  };
}

export function candidateDuplicateGroupKey(input: {
  firstName: string;
  lastName: string;
  linkedinUrl: string | null;
}): string | null {
  if (input.linkedinUrl) {
    return `li:${input.linkedinUrl.toLowerCase()}`;
  }
  if (isPlaceholderCandidateName(input.firstName, input.lastName)) return null;
  return `name:${input.firstName.trim().toLowerCase()}::${input.lastName.trim().toLowerCase()}`;
}