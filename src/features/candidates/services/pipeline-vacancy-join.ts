import type { CandidateVacancyLink } from "@/features/candidates/domain";

export const UNAVAILABLE_VACANCY_TITLE = "Vacature niet beschikbaar";

export type VacancyRowSummary = {
  id: string;
  title: string;
  location: string | null;
};

export type PipelineRowForJoin = {
  vacancy_id: string;
  stage: string;
  created_at: string;
};

export function mapPipelineRowsToVacancyLinks(
  rows: PipelineRowForJoin[],
  vacancyMap: Map<string, VacancyRowSummary>,
): CandidateVacancyLink[] {
  return rows.map((row) => {
    const vacancyId = row.vacancy_id;
    const vacancy = vacancyMap.get(vacancyId);
    if (!vacancy) {
      return {
        vacancyId,
        vacancyTitle: UNAVAILABLE_VACANCY_TITLE,
        vacancyLocation: null,
        pipelineStage: row.stage,
        linkedAt: row.created_at,
        vacancyUnavailable: true,
      };
    }

    return {
      vacancyId: vacancy.id,
      vacancyTitle: vacancy.title,
      vacancyLocation: vacancy.location,
      pipelineStage: row.stage,
      linkedAt: row.created_at,
      vacancyUnavailable: false,
    };
  });
}