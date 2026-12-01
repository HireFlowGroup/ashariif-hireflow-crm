import "server-only";

import type { AuthenticatedServiceContext } from "@/lib/api/authenticated-context";
import type { CandidateCommunication } from "@/features/candidate-communications/domain/types";
import { createCandidateCommunicationsServiceFromClient } from "@/features/candidate-communications/create-candidate-communications-service";
import { createCandidatesServiceFromClient } from "@/features/candidates/create-candidates-service";
import { toCandidateId } from "@/features/candidates/domain";
import { createVacanciesServiceFromClient } from "@/features/vacancies/create-vacancies-service";
import { toVacancyId } from "@/features/vacancies/domain";
import { createCompaniesServiceFromClient } from "@/features/companies/create-companies-service";
import { toCompanyId } from "@/features/companies/domain";
import type { SupabaseClient } from "@supabase/supabase-js";

export type OutreachStudioContext = {
  candidateName: string;
  role: string | null;
  employer: string | null;
  location: string | null;
  skills: string[];
  summary: string | null;
  linkedinUrl: string | null;
  email: string | null;
  vacancyTitle: string;
  vacancyLocation: string | null;
  companyName: string | null;
  priorSubjects: string[];
  communications: CandidateCommunication[];
};

export class OutreachStudioContextError extends Error {
  readonly code: "not_found" | "forbidden";

  constructor(message: string, code: OutreachStudioContextError["code"]) {
    super(message);
    this.name = "OutreachStudioContextError";
    this.code = code;
  }
}

export async function loadOutreachStudioContext(
  context: AuthenticatedServiceContext,
  client: SupabaseClient,
  candidateId: string,
  vacancyId: string,
): Promise<OutreachStudioContext> {
  const candidatesService = createCandidatesServiceFromClient(client);
  const detail = await candidatesService.getCandidateDetail(context, toCandidateId(candidateId));

  const link = detail.vacancies.find((v) => v.vacancyId === vacancyId);
  if (!link || link.vacancyUnavailable) {
    throw new OutreachStudioContextError(
      "Vacature is niet gekoppeld aan deze kandidaat.",
      "forbidden",
    );
  }

  const vacanciesService = createVacanciesServiceFromClient(client);
  const vacancy = await vacanciesService.getVacancy(context, toVacancyId(vacancyId));

  let companyName: string | null = null;
  try {
    const companiesService = createCompaniesServiceFromClient(client);
    const company = await companiesService.getCompany(context, toCompanyId(vacancy.companyId));
    companyName = company.name;
  } catch {
    companyName = null;
  }

  const communicationsService = createCandidateCommunicationsServiceFromClient(client);
  const communications = await communicationsService.listForCandidate(context, candidateId, {
    vacancyId,
  });

  const priorSubjects = communications
    .slice(0, 5)
    .map((c) => c.subject)
    .filter(Boolean);

  const c = detail.candidate;

  return {
    candidateName: `${c.firstName} ${c.lastName}`.trim(),
    role: c.candidateCurrentRole,
    employer: c.currentEmployer,
    location: c.location,
    skills: c.skills ?? [],
    summary: c.summary,
    linkedinUrl: c.linkedinUrl,
    email: c.email,
    vacancyTitle: vacancy.title,
    vacancyLocation: vacancy.location,
    companyName,
    priorSubjects,
    communications,
  };
}