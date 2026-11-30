export const RECRUITMENT_STATUSES = [
  "new",
  "to_review",
  "selected",
  "contacted",
  "in_conversation",
  "interview",
  "hired",
  "rejected",
] as const;

export type RecruitmentStatus = (typeof RECRUITMENT_STATUSES)[number];

const LABELS_NL: Record<RecruitmentStatus, string> = {
  new: "Nieuw",
  to_review: "Te beoordelen",
  selected: "Geselecteerd",
  contacted: "Benaderd",
  in_conversation: "In gesprek",
  interview: "Interview",
  hired: "Aangenomen",
  rejected: "Afgewezen",
};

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