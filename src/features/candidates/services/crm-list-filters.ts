import type { CandidateCrmListItem } from "@/features/candidates/domain";
import type { ListCrmCandidatesInput } from "@/features/candidates/domain/crm-list.types";
import {
  candidateDuplicateGroupKey,
  formatCandidateDisplayName,
  isPlaceholderCandidateName,
} from "@/features/candidates/domain/candidate-display";
import {
  normalizeVacancyPipelineStage,
} from "@/features/candidates/domain/vacancy-pipeline-stage";

function matchesSearch(item: CandidateCrmListItem, search: string): boolean {
  const q = search.trim().toLowerCase();
  if (!q) return true;
  const display = formatCandidateDisplayName(item).toLowerCase();
  const fields = [
    display,
    item.firstName,
    item.lastName,
    item.candidateCurrentRole ?? "",
    item.currentEmployer ?? "",
    item.location ?? "",
    item.linkedinUrl ?? "",
  ]
    .join(" ")
    .toLowerCase();
  return fields.includes(q);
}

export function applyCrmListFilters(
  items: CandidateCrmListItem[],
  input: ListCrmCandidatesInput,
): CandidateCrmListItem[] {
  let out = [...items];

  if (input.hideUnverifiedNames !== false) {
    out = out.filter((c) => !isPlaceholderCandidateName(c.firstName, c.lastName));
  }

  if (input.search) {
    out = out.filter((c) => matchesSearch(c, input.search!));
  }

  if (input.location?.trim()) {
    const loc = input.location.trim().toLowerCase();
    out = out.filter((c) => (c.location ?? "").toLowerCase().includes(loc));
  }

  if (input.pipelineStage) {
    out = out.filter(
      (c) =>
        normalizeVacancyPipelineStage(c.primaryVacancy?.pipelineStage) === input.pipelineStage,
    );
  } else if (input.recruitmentStatus) {
    out = out.filter((c) => c.recruitmentStatus === input.recruitmentStatus);
  }

  if (input.matchTier) {
    out = out.filter((c) => c.sourcingMatchTier === input.matchTier);
  }

  if (input.minMatchScore != null) {
    out = out.filter((c) => (c.sourcingMatchScore ?? 0) >= input.minMatchScore!);
  }

  if (input.shortlistOnly) {
    out = out.filter((c) => {
      if (c.primaryVacancy?.pipelineStage) {
        return normalizeVacancyPipelineStage(c.primaryVacancy.pipelineStage) === "shortlisted";
      }
      return c.recruitmentStatus === "selected" || c.recruitmentStatus === "proposed";
    });
  }

  const sort = input.sort ?? "updated_desc";
  out.sort((a, b) => {
    if (sort === "score_desc" || sort === "score_asc") {
      const sa = a.sourcingMatchScore ?? -1;
      const sb = b.sourcingMatchScore ?? -1;
      return sort === "score_desc" ? sb - sa : sa - sb;
    }
    const ta = a.updatedAt;
    const tb = b.updatedAt;
    return sort === "updated_asc" ? ta.localeCompare(tb) : tb.localeCompare(ta);
  });

  return out;
}

export type DuplicateCandidateGroup = {
  groupKey: string;
  candidateIds: string[];
  displayName: string;
  linkedinUrl: string | null;
};

export function findDuplicateCandidateGroups(items: CandidateCrmListItem[]): DuplicateCandidateGroup[] {
  const map = new Map<string, CandidateCrmListItem[]>();
  for (const item of items) {
    const key = candidateDuplicateGroupKey({
      firstName: item.firstName,
      lastName: item.lastName,
      linkedinUrl: item.linkedinUrl,
    });
    if (!key) continue;
    map.set(key, [...(map.get(key) ?? []), item]);
  }

  return [...map.entries()]
    .filter(([, rows]) => rows.length > 1)
    .map(([groupKey, rows]) => ({
      groupKey,
      candidateIds: rows.map((r) => r.id),
      displayName: formatCandidateDisplayName(rows[0]!),
      linkedinUrl: rows[0]!.linkedinUrl,
    }));
}