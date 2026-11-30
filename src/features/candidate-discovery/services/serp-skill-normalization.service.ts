/** Verwijdert deeltokens (bijv. talent, acquisition) wanneer een langere term (talent acquisition) al matcht. */
export function dedupeOverlappingTerms(terms: string[]): string[] {
  const unique = [...new Set(terms.map((t) => t.trim()).filter(Boolean))];
  unique.sort((a, b) => b.length - a.length);

  const kept: string[] = [];
  for (const term of unique) {
    const lower = term.toLowerCase();
    const covered = kept.some((k) => {
      const kl = k.toLowerCase();
      return kl.includes(lower) && kl.length > lower.length;
    });
    if (!covered) kept.push(term);
  }
  return kept;
}

export function extractSkillPhrasesFromText(blob: string): string[] {
  const phrases: string[] = [];
  const patterns = [
    /\b(talent acquisition)\b/gi,
    /\b(full[\s-]?stack)\b/gi,
    /\b(type\s*script)\b/gi,
    /\b(node\.?\s*js)\b/gi,
    /\b(react\.?js?)\b/gi,
    /\b(human resources)\b/gi,
    /\b(financial controller)\b/gi,
  ];
  for (const pattern of patterns) {
    for (const match of blob.matchAll(pattern)) {
      if (match[0]) phrases.push(match[0].replace(/\s+/g, " ").trim());
    }
  }
  return dedupeOverlappingTerms(phrases);
}

export function literalSkillsFromVacancyTerms(serpText: string, vacancySkillTerms: string[]): string[] {
  const combined = dedupeOverlappingTerms([
    ...extractSkillPhrasesFromText(vacancySkillTerms.join(" ")),
    ...dedupeOverlappingTerms(vacancySkillTerms),
  ]).sort((a, b) => b.length - a.length);

  const lower = serpText.toLowerCase();
  const matched: string[] = [];
  for (const term of combined) {
    if (term.length < 3) continue;
    if (lower.includes(term.toLowerCase())) {
      matched.push(term);
    }
  }
  return dedupeOverlappingTerms(matched);
}