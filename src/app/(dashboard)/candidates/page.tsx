import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { CandidatesWorkspace } from "@/components/candidates/candidates-workspace";
import { PageHeader } from "@/components/layout/page-header";
import { getAuthenticatedServiceContext } from "@/lib/api/authenticated-context";
import { authRoutes } from "@/config/navigation";

export const metadata: Metadata = {
  title: "Candidates",
};

export default async function CandidatesPage() {
  const context = await getAuthenticatedServiceContext();
  if (!context) {
    redirect(authRoutes.login);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Candidates"
        description="Vind kandidaten via AI Sourcing en beheer opgeslagen profielen in één CRM-overzicht."
      />
      <CandidatesWorkspace />
    </div>
  );
}