import { createCandidatesService } from "@/features/candidates/create-candidates-service";
import type { CandidateContext } from "@/features/candidates/domain";
import { VacancyRecruitmentPipelineClient } from "@/components/vacancies/vacancy-recruitment-pipeline-client";

export async function VacancyLinkedCandidates(props: {
  context: CandidateContext;
  vacancyId: string;
  vacancyTitle: string;
}) {
  const service = await createCandidatesService();
  const { items, total } = await service.listCrmCandidates(props.context, {
    vacancyId: props.vacancyId,
    limit: 200,
    sort: "score_desc",
    hideUnverifiedNames: true,
  });

  const initialItems = items.map((c) => ({
    id: c.id,
    firstName: c.firstName,
    lastName: c.lastName,
    candidateCurrentRole: c.candidateCurrentRole,
    currentEmployer: c.currentEmployer,
    linkedinUrl: c.linkedinUrl,
    sourcingMatchScore: c.sourcingMatchScore,
    sourcingMatchTier: c.sourcingMatchTier,
    notes: c.notes,
    primaryVacancy: c.primaryVacancy
      ? {
          pipelineStage: c.primaryVacancy.pipelineStage,
          linkedAt: c.primaryVacancy.linkedAt,
        }
      : null,
  }));

  return (
    <VacancyRecruitmentPipelineClient
      vacancyId={props.vacancyId}
      vacancyTitle={props.vacancyTitle}
      initialItems={initialItems}
      initialTotal={total}
    />
  );
}