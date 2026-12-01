import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { CandidatesWorkspace } from "@/components/candidates/candidates-workspace";
import { WorkspacePage } from "@/components/layout/workspace-page";
import { getAuthenticatedServiceContext } from "@/lib/api/authenticated-context";
import { authRoutes } from "@/config/navigation";

export const metadata: Metadata = {
  title: "Candidates",
};

type PageProps = { searchParams: Promise<{ vacancyId?: string; tab?: string }> };

export default async function CandidatesPage({ searchParams }: PageProps) {
  const context = await getAuthenticatedServiceContext();
  if (!context) {
    redirect(authRoutes.login);
  }

  const query = await searchParams;
  const initialTab =
    query.tab === "saved" ? "saved" : query.tab === "sourcing" || query.vacancyId ? "sourcing" : undefined;

  return (
    <WorkspacePage
      title="Candidates"
      description="Vind kandidaten via AI Sourcing en beheer opgeslagen profielen in één commercieel CRM-overzicht."
    >
      <CandidatesWorkspace initialVacancyId={query.vacancyId} initialTab={initialTab} />
    </WorkspacePage>
  );
}