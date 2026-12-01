"use client";

import Link from "next/link";
import { Sparkles } from "lucide-react";

import { OutreachDashboard } from "@/components/outreach/outreach-dashboard";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function OutreachPage() {
  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-medium">Recruitment — AI Outreach Studio</p>
            <p className="text-sm text-muted-foreground">
              Gepersonaliseerde kandidaatconcepten (LinkedIn / e-mail). Geen automatische verzending.
            </p>
          </div>
          <Button render={<Link href="/outreach/studio" />}>
            <Sparkles className="size-4" />
            Open AI Outreach Studio
          </Button>
        </CardContent>
      </Card>
      <OutreachDashboard />
    </div>
  );
}
