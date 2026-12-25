import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { LazyLeadCaptureCard } from "@/components/lead/lazy-lead-capture-card";
import { SectionHeader } from "@/components/ui/section-header";
import { ModelCatalogPanel } from "@/components/workload/model-catalog-panel";
import { WorkloadWorkspace } from "@/components/workload/workload-workspace";
import { optimizeWorkloadCost } from "@/lib/cost-engine";
import { getServerEnvStatus } from "@/lib/env";
import {
  getAllCatalogModels,
  getVerifiedModels,
} from "@/lib/models/pricing-registry";
import {
  encodeWorkloadShareParams,
  parseSharedWorkloadFromSearch,
} from "@/lib/storage/share-url";
import { formatCurrencyUsd } from "@/lib/utils/format";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const resolved = await searchParams;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(resolved)) {
    if (typeof value === "string") {
      query.set(key, value);
    } else if (Array.isArray(value) && typeof value[0] === "string") {
      query.set(key, value[0]);
    }
  }

  const parsedShare = parseSharedWorkloadFromSearch(query.toString());
  if (parsedShare.status !== "ok") {
    return {};
  }

  const analysis = optimizeWorkloadCost(parsedShare.workload);
  const shareQuery = encodeWorkloadShareParams(parsedShare.workload).toString();
  const ogImageUrl = `/api/og?${shareQuery}`;

  const title =
    analysis.status === "calculated" && analysis.monthlySavingsUsd !== null
      ? `Shared Estimate: Save ${formatCurrencyUsd(analysis.monthlySavingsUsd)}/mo (${analysis.baseline.displayName})`
      : `Shared Workload Estimate (${analysis.baseline.displayName})`;
  const description =
    analysis.status === "calculated" &&
    analysis.currentMonthlySpendUsd !== null &&
    analysis.optimizedMonthlySpendUsd !== null
      ? `Current spend ${formatCurrencyUsd(analysis.currentMonthlySpendUsd)}/mo vs. optimized ${formatCurrencyUsd(analysis.optimizedMonthlySpendUsd)}/mo across verified provider pricing.`
      : "Deterministic LLM workload estimate across verified provider pricing.";

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImageUrl],
    },
  };
}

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
