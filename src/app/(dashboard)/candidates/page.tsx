import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { CandidatesWorkspace } from "@/components/candidates/candidates-workspace";
import { PageHeader } from "@/components/layout/page-header";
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
  const initialTab = query.tab === "saved" || query.vacancyId ? "saved" : undefined;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Candidates"
        description="Vind kandidaten via AI Sourcing en beheer opgeslagen profielen in één CRM-overzicht."
      />
      <CandidatesWorkspace initialVacancyId={query.vacancyId} initialTab={initialTab} />
    </div>
  );
}