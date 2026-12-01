export type LinkCandidateFailure = {
  candidateId: string;
  reason: string;
};

export type LinkCandidatesToVacancyResult = {
  linked: number;
  alreadyLinked: string[];
  failed: LinkCandidateFailure[];
};

/** Bepaalt HTTP-status voor POST link — moet overeenkomen met feitelijke opslag in body. */
export function httpStatusForLinkCandidatesResult(result: LinkCandidatesToVacancyResult): number {
  if (result.linked === 0 && result.failed.length > 0) {
    return 422;
  }
  if (result.linked === 0 && result.alreadyLinked.length > 0 && result.failed.length === 0) {
    return 409;
  }
  return 201;
}