import type {
  CandidateDiscoveryUnknownField,
  ParsedSerpProfile,
} from "@/features/candidate-discovery/domain/candidate-discovery.types";
import { parseNameHintsFromLinkedInUrl } from "@/features/candidates/domain/candidate-display";
import { normalizeLinkedInProfileUrl } from "@/features/candidate-discovery/services/linkedin-profile-url.validator";
import {
  sanitizeRoleFromSerp,
} from "@/features/candidate-discovery/services/serp-profile-sanitize";
import type { SearchResultItem } from "@/features/lead-intelligence/providers/manager/types";

const LINKEDIN_TITLE_SUFFIX = /\s*[\|–-]\s*linkedin.*$/i;
const TITLE_ROLE_SPLIT = /\s*[\|–-]\s*/;
const YEARS_IN_TEXT = /(\d+)\+?\s*(?:jaar|years)/i;
const ROLE_LIKE_WORDS =
  /^(senior|junior|medior|lead|head|chief|principal|staff|intern|freelance|software|frontend|backend|developer|engineer|manager|consultant|specialist|recruiter|corporate|hr|only|role)\b/i;

function looksLikePersonName(parts: string[]): boolean {
  if (parts.length < 2 || parts.length > 5) return false;
  if (ROLE_LIKE_WORDS.test(parts[0]!)) return false;
  if (parts.some((part) => ROLE_LIKE_WORDS.test(part))) return false;
  return parts.every((part) => /^[\p{L}'-]+$/u.test(part));
}

function parseNameFromTitle(title: string): { firstName: string; lastName: string; unknown: boolean } {
  const cleaned = title.replace(LINKEDIN_TITLE_SUFFIX, "").trim();
  const segments = cleaned.split(TITLE_ROLE_SPLIT).map((s) => s.trim()).filter(Boolean);
  const namePart = segments[0] ?? cleaned;

  const parts = namePart.split(/\s+/).filter((p) => p.length > 0);
  if (looksLikePersonName(parts)) {
    return {
      firstName: parts[0]!,
      lastName: parts.slice(1).join(" "),
      unknown: false,
    };
  }

  return { firstName: "Onbekend", lastName: "Onbekend", unknown: true };
}

function resolveNameFromSource(
  serpTitle: string,
  normalizedProfileUrl: string,
): { firstName: string; lastName: string; unknown: boolean } {
  const fromTitle = parseNameFromTitle(serpTitle);
  if (!fromTitle.unknown) return fromTitle;

  const fromUrl = parseNameHintsFromLinkedInUrl(normalizedProfileUrl);
  if (fromUrl) {
    return { firstName: fromUrl.firstName, lastName: fromUrl.lastName, unknown: true };
  }

  return fromTitle;
}

function parseRoleFromTitle(title: string): string | null {
  const cleaned = title.replace(LINKEDIN_TITLE_SUFFIX, "").trim();
  const segments = cleaned.split(TITLE_ROLE_SPLIT).map((s) => s.trim()).filter(Boolean);
  if (segments.length >= 2) {
    const role = segments.slice(1).join(" - ").trim();
    return role.length >= 2 ? role.slice(0, 200) : null;
  }
  return null;
}

function literalSkillsFromSerp(
  serpText: string,
  vacancySkillTerms: string[],
): string[] {
  const lower = serpText.toLowerCase();
  const matched: string[] = [];
  for (const term of vacancySkillTerms) {
    const normalized = term.toLowerCase();
    if (normalized.length < 3) continue;
    if (lower.includes(normalized)) {
      matched.push(term);
    }
  }
  return [...new Set(matched)];
}

function literalLocationFromSerp(
  snippet: string,
  vacancyLocation: string | null,
): string | null {
  if (!vacancyLocation) return null;
  const loc = vacancyLocation.toLowerCase();
  if (snippet.toLowerCase().includes(loc)) {
    return vacancyLocation;
  }
  return null;
}

function parseExperienceYears(snippet: string): number | null {
  const match = snippet.match(YEARS_IN_TEXT);
  if (!match?.[1]) return null;
  const years = Number.parseInt(match[1], 10);
  return Number.isFinite(years) ? years : null;
}

const EMPLOYER_BIJ = /\b(?:bij|at|@)\s+(.+?)(?:\s*[\|–-]\s*linkedin|\s*$)/i;

function parseEmployerFromRole(role: string | null, snippet: string, title: string): string | null {
  if (role) {
    const bijMatch = role.match(/\b(?:bij|at|@)\s+(.+)/i);
    if (bijMatch?.[1]) {
      return bijMatch[1].replace(/\s*[\|–-]\s*.*$/i, "").trim().slice(0, 160) || null;
    }
  }

  const titleMatch = title.match(EMPLOYER_BIJ);
  if (titleMatch?.[1]) {
    return titleMatch[1].trim().slice(0, 160) || null;
  }

  const snippetMatch = snippet.match(/\b(?:werkzaam bij|werkt bij|working at)\s+([^.;|]+)/i);
  if (snippetMatch?.[1]) {
    return snippetMatch[1].trim().slice(0, 160) || null;
  }

  return null;
}

function parseRelevantExperience(snippet: string, experienceYears: number | null): string | null {
  if (!snippet.trim()) return null;

  const sentence = snippet
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .find((s) => /ervaring|experience|jaar|years|recruit|talent|werving/i.test(s));

  if (sentence) return sentence.slice(0, 240);
  if (experienceYears != null) return `${experienceYears} jaar ervaring vermeld in zoeksnippet.`;
  return snippet.slice(0, 200).trim() || null;
}

export type ParseSerpProfileInput = {
  item: SearchResultItem;
  vacancySkillTerms: string[];
  vacancyLocation: string | null;
};

export function parseSerpToCandidateProfile(input: ParseSerpProfileInput): ParsedSerpProfile | null {
  const urlCheck = normalizeLinkedInProfileUrl(input.item.url);
  if (!urlCheck.ok) {
    return null;
  }

  const serpTitle = input.item.title?.trim() || "";
  const serpSnippet = input.item.description?.trim() || "";
  const serpBlob = `${serpTitle} ${serpSnippet}`.trim();

  const { firstName, lastName, unknown: nameUnknown } = resolveNameFromSource(
    serpTitle,
    urlCheck.value.normalizedUrl,
  );
  const roleFromTitle = sanitizeRoleFromSerp(parseRoleFromTitle(serpTitle), serpTitle);
  const location = literalLocationFromSerp(serpBlob, input.vacancyLocation);
  const skills = literalSkillsFromSerp(serpBlob, input.vacancySkillTerms);
  const experienceYears = parseExperienceYears(serpSnippet);
  const currentEmployer = parseEmployerFromRole(roleFromTitle, serpSnippet, serpTitle);
  const relevantExperience = parseRelevantExperience(serpSnippet, experienceYears);

  const unknownFields: CandidateDiscoveryUnknownField[] = [];
  if (nameUnknown) {
    unknownFields.push("firstName", "lastName");
  }
  if (!roleFromTitle) unknownFields.push("candidateCurrentRole");
  if (!currentEmployer) unknownFields.push("currentEmployer");
  if (!location) unknownFields.push("location");
  if (!serpSnippet) unknownFields.push("summary");
  if (skills.length === 0) unknownFields.push("skills");
  if (experienceYears === null) unknownFields.push("experienceYears");
  if (!relevantExperience) unknownFields.push("relevantExperience");
  unknownFields.push("salary", "email", "phone", "availability");

  return {
    linkedinUrl: urlCheck.value.normalizedUrl,
    firstName,
    lastName,
    candidateCurrentRole: roleFromTitle,
    currentEmployer,
    location,
    relevantExperience,
    summary: serpSnippet || null,
    skills,
    experienceYears,
    unknownFields: [...new Set(unknownFields)],
    serpTitle,
    serpSnippet,
    serpUrl: input.item.url,
  };
}