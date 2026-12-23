import { ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { LazyLeadCaptureCard } from "@/components/lead/lazy-lead-capture-card";
import { SectionHeader } from "@/components/ui/section-header";
import { ModelCatalogPanel } from "@/components/workload/model-catalog-panel";
import { WorkloadWorkspace } from "@/components/workload/workload-workspace";
import { getServerEnvStatus } from "@/lib/env";
import {
  getAllCatalogModels,
  getVerifiedModels,
} from "@/lib/models/pricing-registry";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const envStatus = getServerEnvStatus();
  const catalogModels = getAllCatalogModels();
  const verifiedModels = getVerifiedModels();

  return (
    <AppShell
      envStatus={envStatus}
      catalogModelCount={catalogModels.length}
      verifiedModelCount={verifiedModels.length}
    >
      <div id="overview" className="space-y-8">
        <SectionHeader
          eyebrow="Workload Intake & Modeling"
          title="Understand and optimize your LLM spend."
          description="Capture your current model stack, monthly traffic volume, and prompt characteristics to establish a clean baseline for cross-provider cost optimization."
          actions={
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600 shadow-2xs">
              <ShieldCheck
                className="h-4 w-4 text-emerald-600"
                aria-hidden="true"
              />
              <span>
                No fabricated prices ·{" "}
                {envStatus.databaseConfigured
                  ? "Neon PostgreSQL ready"
                  : "Browser fallback active"}
              </span>
            </div>
          }
        />

        <WorkloadWorkspace
          aiIntakeConfigured={envStatus.aiIntakeConfigured}
          databaseConfigured={envStatus.databaseConfigured}
        />

        <ModelCatalogPanel />

        <LazyLeadCaptureCard databaseConfigured={envStatus.databaseConfigured} />
      </div>
    </AppShell>
  );
}
