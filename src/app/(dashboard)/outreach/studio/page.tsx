import { OutreachStudioClient } from "@/components/outreach/outreach-studio-client";

type PageProps = {
  searchParams: Promise<{ candidateId?: string; vacancyId?: string }>;
};

export default async function OutreachStudioPage({ searchParams }: PageProps) {
  const params = await searchParams;
  return (
    <OutreachStudioClient
      initialCandidateId={params.candidateId}
      initialVacancyId={params.vacancyId}
    />
  );
}