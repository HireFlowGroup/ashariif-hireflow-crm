import type { Metadata } from "next";
import Link from "next/link";
import { redirect, notFound } from "next/navigation";

import { CandidateDetailClient } from "@/components/candidates/candidate-detail-client";
import { WorkspacePage } from "@/components/layout/workspace-page";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getAuthenticatedServiceContext } from "@/lib/api/authenticated-context";
import { createCandidatesService } from "@/features/candidates/create-candidates-service";
import { toCandidateId } from "@/features/candidates/domain";
import { authRoutes } from "@/config/navigation";

export const metadata: Metadata = {
  title: "Kandidaat",
};

type Props = { params: Promise<{ candidateId: string }> };

export default async function CandidateDetailPage({ params }: Props) {
  const context = await getAuthenticatedServiceContext();
  if (!context) redirect(authRoutes.login);

  const { candidateId } = await params;
  const service = await createCandidatesService();
  const candidate = await service.getCandidate(context, toCandidateId(candidateId)).catch(() => null);
  if (!candidate) notFound();

  return (
    <WorkspacePage
      title={`${candidate.firstName} ${candidate.lastName}`}
      description="Kandidaatprofiel, vacaturekoppelingen en outreach (handmatig)."
      actions={
        <Link href="/candidates" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
          ← Terug naar CRM
        </Link>
      }
    >
      <CandidateDetailClient candidateId={candidateId} />
    </WorkspacePage>
  );
}