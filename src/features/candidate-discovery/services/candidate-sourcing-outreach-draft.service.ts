import "server-only";

import type { CandidateDiscoveryProposal } from "@/features/candidate-discovery/domain/candidate-discovery.persistence.types";
import type { Vacancy } from "@/features/vacancies/domain";

export type CandidateOutreachDraft = {
  subject: string;
  bodyText: string;
  channel: "linkedin_message";
  warnings: string[];
  generatedAt: string;
};

export function buildCandidateSourcingOutreachDraft(
  proposal: CandidateDiscoveryProposal,
  vacancy: Vacancy,
): CandidateOutreachDraft {
  const name = `${proposal.firstName} ${proposal.lastName}`.trim();
  const greetingName = proposal.firstName !== "Onbekend" ? proposal.firstName : name;
  const role = proposal.candidateCurrentRole ?? null;
  const employer = proposal.currentEmployer;
  const location = proposal.location;
  const strengths = proposal.matchStrongPoints.slice(0, 2);
  const experience = proposal.relevantExperience;
  const warnings = [
    "Geen automatische verzending — concept alleen.",
    "Gebruik uitsluitend feiten uit het openbare LinkedIn-snippet.",
  ];

  const roleSentence =
    role && employer
      ? `In het openbare profiel zie ik dat je als ${role} werkzaam bent bij ${employer}.`
      : role
        ? `In het openbare profiel zie ik dat je als ${role} actief bent.`
        : employer
          ? `In het openbare profiel komt ${employer} als huidige werkgever naar voren.`
          : null;

  const locationSentence =
    location && vacancy.location
      ? `Qua regio lijkt ${location} goed aan te sluiten bij onze zoekrichting rond ${vacancy.location}.`
      : null;

  const bodyLines = [
    `Beste ${greetingName},`,
    "",
    `Ik neem contact met je op naar aanleiding van onze open vacature "${vacancy.title}"${vacancy.location ? ` (${vacancy.location})` : ""}. Je profiel kwam naar voren via een publiek geïndexeerde professionele bron — geen geautomatiseerde benadering.`,
    roleSentence,
    locationSentence,
    experience ? `Kort uit de publieke bron: ${experience}` : null,
    strengths.length > 0 ? `Waarom ik denk dat dit interessant kan zijn: ${strengths.join(" ")}` : null,
    "",
    "Sta je open voor een kort en vrijblijvend gesprek van 15 minuten? Dan licht ik de rol graag persoonlijk toe.",
    "",
    "Met vriendelijke groet,",
    "[Uw naam]",
  ].filter(Boolean);

  return {
    subject: `${vacancy.title}${vacancy.location ? ` · ${vacancy.location}` : ""} — kennismaking`,
    bodyText: bodyLines.join("\n"),
    channel: "linkedin_message",
    warnings,
    generatedAt: new Date().toISOString(),
  };
}