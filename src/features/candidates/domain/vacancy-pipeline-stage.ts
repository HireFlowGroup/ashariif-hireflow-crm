/**
 * Vacature-specifieke recruitmentstatus — bron van waarheid in pipeline_entries.stage.
 */
export const VACANCY_PIPELINE_STAGES = [
  "discovered",
  "shortlisted",
  "contacted",
  "responded",
  "screening",
  "interview",
  "submitted",
  "offer",
  "placed",
  "rejected",
  "archived",
] as const;

export type VacancyPipelineStage = (typeof VACANCY_PIPELINE_STAGES)[number];

const LABELS_NL: Record<VacancyPipelineStage, string> = {
  discovered: "Gevonden",
  shortlisted: "Shortlist",
  contacted: "Benaderd",
  responded: "Gereageerd",
  screening: "Screening",
  interview: "Interview",
  submitted: "Voorgesteld",
  offer: "Aanbod",
  placed: "Geplaatst",
  rejected: "Afgewezen",
  archived: "Gearchiveerd",
};

/** Oude pipeline_entries-waarden vóór stage-migratie. */
const LEGACY_TO_CANONICAL: Record<string, VacancyPipelineStage> = {
  applied: "discovered",
  screening: "discovered",
  interview: "interview",
  offer: "offer",
  hired: "placed",
  rejected: "rejected",
};

/** Schrijf-fallback wanneer uitgebreide constraint nog niet is toegepast. */
export function vacancyPipelineStageForInsert(stage: VacancyPipelineStage): string {
  const legacy: Partial<Record<VacancyPipelineStage, string>> = {
    discovered: "applied",
    shortlisted: "screening",
    contacted: "screening",
    responded: "screening",
    screening: "screening",
    interview: "interview",
    submitted: "screening",
    offer: "offer",
    placed: "hired",
    rejected: "rejected",
    archived: "rejected",
  };
  return legacy[stage] ?? stage;
}

export function normalizeVacancyPipelineStage(raw: string | null | undefined): VacancyPipelineStage {
  if (!raw) return "discovered";
  if ((VACANCY_PIPELINE_STAGES as readonly string[]).includes(raw)) {
    return raw as VacancyPipelineStage;
  }
  return LEGACY_TO_CANONICAL[raw] ?? "discovered";
}

export function vacancyPipelineStageLabel(stage: string | null | undefined): string {
  const normalized = normalizeVacancyPipelineStage(stage);
  return LABELS_NL[normalized];
}

export function isVacancyPipelineStage(value: string): value is VacancyPipelineStage {
  return (VACANCY_PIPELINE_STAGES as readonly string[]).includes(value);
}

export const VACANCY_PIPELINE_STAGES_ORDERED: VacancyPipelineStage[] = [...VACANCY_PIPELINE_STAGES];