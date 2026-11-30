export const RECRUITMENT_STATUSES = [
  "new",
  "to_review",
  "selected",
  "contacted",
  "in_conversation",
  "interview",
  "proposed",
  "hired",
  "rejected",
  "archived",
] as const;

export type RecruitmentStatus = (typeof RECRUITMENT_STATUSES)[number];

const LABELS_NL: Record<RecruitmentStatus, string> = {
  new: "Nieuw",
  to_review: "Beoordeeld",
  selected: "Shortlist",
  contacted: "Benaderd",
  in_conversation: "Reactie ontvangen",
  interview: "Interview",
  proposed: "Voorgesteld",
  hired: "Geplaatst",
  rejected: "Afgewezen",
  archived: "Gearchiveerd",
};

/** Primaire pipeline voor commerciële opvolging (afgewezen/archief apart). */
export const PIPELINE_RECRUITMENT_STATUSES: RecruitmentStatus[] = [
  "new",
  "to_review",
  "selected",
  "contacted",
  "in_conversation",
  "interview",
  "proposed",
  "hired",
];

export function recruitmentStatusLabel(status: RecruitmentStatus | string | null | undefined): string {
  if (!status) return "—";
  return LABELS_NL[status as RecruitmentStatus] ?? status;
}

export function isRecruitmentStatus(value: string): value is RecruitmentStatus {
  return (RECRUITMENT_STATUSES as readonly string[]).includes(value);
}

export const MATCH_TIER_LABELS: Record<string, string> = {
  strong_match: "Strong match",
  potential_match: "Potential match",
  needs_review: "Needs review",
};