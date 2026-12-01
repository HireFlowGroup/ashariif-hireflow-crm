import type { ZodError } from "zod";

const FIELD_LABELS: Record<string, string> = {
  companyId: "Bedrijf",
  title: "Functietitel",
  description: "Omschrijving",
  location: "Locatie",
  employmentType: "Dienstverband",
  salaryMin: "Minimumsalaris",
  salaryMax: "Maximumsalaris",
  requirements: "Vereisten",
  status: "Status",
  ownerId: "Eigenaar",
};

export function vacancyRequestValidationMessage(error: ZodError): string {
  const issue = error.issues[0];
  if (!issue) {
    return "Controleer de invoer en probeer het opnieuw.";
  }

  if (issue.code === "invalid_type") {
    const field = FIELD_LABELS[String(issue.path[0])] ?? "Invoer";
    if (issue.received === "null" || issue.received === "undefined") {
      return `${field}: dit veld is optioneel — laat het leeg of vul een waarde in.`;
    }
    return `${field}: ongeldige invoer.`;
  }

  return issue.message;
}