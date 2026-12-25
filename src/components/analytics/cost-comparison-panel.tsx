"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import {
  Activity,
  AlertCircle,
  BarChart3,
  Check,
  CheckCircle2,
  Info,
  Link2,
  ShieldAlert,
  TrendingDown,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  formatModelTierLabel,
} from "@/lib/models/pricing-registry";
import { buildShareableWorkloadUrl } from "@/lib/storage/share-url";
import {
  formatCompactNumber,
  formatCurrencyUsd,
  formatInteger,
} from "@/lib/utils/format";
import type { PortfolioOptimizationSummary } from "@/lib/cost-engine/portfolio";
import type { CostOptimizationAnalysis, WorkloadInput } from "@/types";

interface CostComparisonPanelProps {
  analysis: CostOptimizationAnalysis;
  hasDraftValidationIssues: boolean;
  activeWorkload?: WorkloadInput;
  portfolio?: PortfolioOptimizationSummary;
}

function CostChartsSkeleton({
  showZeroSavingsNotice = false,
}: {
  showZeroSavingsNotice?: boolean;
}) {
  return (
    <div
      className="grid grid-cols-1 gap-4 md:grid-cols-2"
      aria-label="Loading cost comparison charts"
    >
      <div className="rounded-xl border border-slate-200/90 bg-white p-4">
        <div className="mb-3 flex items-start justify-between gap-2">
          <div className="space-y-1.5">
            <div className="h-3.5 w-44 rounded bg-slate-100" />
            <div className="h-3 w-52 rounded bg-slate-100" />
          </div>
          <span className="font-mono text-[11px] font-medium text-slate-400">
            USD/mo
          </span>
        </div>
        <div className="h-56 w-full animate-pulse rounded-lg bg-slate-50" />
      </div>
      <div className="rounded-xl border border-slate-200/90 bg-white p-4">
        <div className="mb-3 flex items-start justify-between gap-2">
          <div className="space-y-1.5">
            <div className="h-3.5 w-48 rounded bg-slate-100" />
            <div className="h-3 w-56 rounded bg-slate-100" />
          </div>
          <span className="font-mono text-[11px] font-medium text-slate-400">
            USD/mo
          </span>
        </div>
        {showZeroSavingsNotice ? (
          <div className="flex h-56 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-4 text-center">
            <BarChart3
              className="mb-2 h-5 w-5 text-slate-400"
              aria-hidden="true"
            />
            <p className="text-xs font-medium text-slate-700">
              $0.00 optimization savings
            </p>
            <p className="mt-1 max-w-xs text-[11px] text-slate-500">
              No lever produced monthly savings for the current inputs and
              verified pricing rules.
            </p>
          </div>
        ) : (
          <div className="h-56 w-full animate-pulse rounded-lg bg-slate-50" />
        )}
      </div>
    </div>
  );
}

const DynamicCostCharts = dynamic(
  () =>
    import("@/components/analytics/cost-charts").then((mod) => mod.CostCharts),
  {
    ssr: false,
    loading: () => <CostChartsSkeleton />,
  },
);

const DynamicCostChartsZeroSavings = dynamic(
  () =>
    import("@/components/analytics/cost-charts").then((mod) => mod.CostCharts),
  {
    ssr: false,
    loading: () => <CostChartsSkeleton showZeroSavingsNotice />,
  },
);

export function CostComparisonPanel({
  analysis,
  hasDraftValidationIssues,
  activeWorkload,
  portfolio,
}: CostComparisonPanelProps) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">(
    "idle",
  );
  const isPortfolio = Boolean(portfolio && portfolio.totalLines > 1);

  const displayedCurrentSpend = isPortfolio
    ? portfolio!.totalCurrentMonthlySpendUsd
    : analysis.currentMonthlySpendUsd;
  const displayedOptimizedSpend = isPortfolio
    ? portfolio!.totalOptimizedMonthlySpendUsd
    : analysis.optimizedMonthlySpendUsd;
  const displayedMonthlySavings = isPortfolio
    ? portfolio!.totalMonthlySavingsUsd
    : analysis.monthlySavingsUsd;
  const displayedAnnualSavings = isPortfolio
    ? portfolio!.totalAnnualSavingsUsd
    : analysis.annualSavingsUsd;
  const displayedSavingsPercent = isPortfolio
    ? portfolio!.totalSavingsPercent
    : analysis.savingsPercent;
  const displayedTotalTokens = isPortfolio
    ? portfolio!.totalMonthlyInputTokens + portfolio!.totalMonthlyOutputTokens
    : analysis.baseline.monthlyInputTokens +
      analysis.baseline.monthlyOutputTokens;

  const isCalculated = isPortfolio
    ? portfolio!.calculatedLines > 0
    : analysis.status === "calculated";
  const hasSavings =
    isCalculated &&
    displayedMonthlySavings !== null &&
    displayedMonthlySavings > 0;

  const chartAnalysis: CostOptimizationAnalysis =
    isPortfolio && portfolio && portfolio.calculatedLines > 0
      ? {
          ...analysis,
          status: "calculated",
          currentMonthlySpendUsd: portfolio.totalCurrentMonthlySpendUsd,
          optimizedMonthlySpendUsd: portfolio.totalOptimizedMonthlySpendUsd,
          monthlySavingsUsd: portfolio.totalMonthlySavingsUsd,
          annualSavingsUsd: portfolio.totalAnnualSavingsUsd,
          savingsPercent: portfolio.totalSavingsPercent,
          perLeverSavings: {
            modelDowngradeUsd: portfolio.aggregatedLeverSavingsUsd.modelDowngrade,
            promptCachingUsd: portfolio.aggregatedLeverSavingsUsd.promptCaching,
            batchProcessingUsd: portfolio.aggregatedLeverSavingsUsd.batchProcessing,
            committedCapacityUsd:
              portfolio.aggregatedLeverSavingsUsd.committedCapacity,
          },
        }
      : analysis;

  async function handleCopyShareLink() {
    if (!activeWorkload || typeof window === "undefined") {
      return;
    }

    try {
      const shareUrl = buildShareableWorkloadUrl(
        activeWorkload,
        window.location.origin,
        window.location.pathname,
      );
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        window.history.replaceState(null, "", shareUrl);
      }
      setCopyState("copied");
      window.setTimeout(() => setCopyState("idle"), 2500);
    } catch {
      setCopyState("error");
      window.setTimeout(() => setCopyState("idle"), 2500);
    }
  }

  return (
    <Card id="workload-summary">
      <CardHeader className="flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 shrink-0 text-indigo-600" aria-hidden="true" />
            <CardTitle>Live Cost &amp; Optimization Summary</CardTitle>
          </div>
          <CardDescription>
            {isPortfolio && portfolio ? (
              <>
                Aggregated deterministic spend across{" "}
                <span className="font-medium text-slate-700">
                  {portfolio.totalLines} workload lines
                </span>{" "}
                (active line:{" "}
                <span className="font-medium text-slate-700">
                  {analysis.baseline.providerName} ·{" "}
                  {analysis.baseline.displayName}
                </span>
                ).
              </>
            ) : (
              <>
                Deterministic calculations updated live from verified official
                rate cards for{" "}
                <span className="font-medium text-slate-700">
                  {analysis.baseline.providerName} ·{" "}
                  {analysis.baseline.displayName}
                </span>
                .
              </>
            )}
          </CardDescription>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {activeWorkload ? (
            <button
              type="button"
              onClick={handleCopyShareLink}
              disabled={hasDraftValidationIssues}
              title="Copy a PII-free shareable link for this workload"
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 shadow-2xs transition-colors hover:bg-indigo-100 hover:text-indigo-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {copyState === "copied" ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
              ) : (
                <Link2 className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
              )}
              <span>
                {copyState === "copied"
                  ? "Link Copied"
                  : copyState === "error"
                    ? "Copy Failed"
                    : "Copy Shareable Link"}
              </span>
            </button>
          ) : null}

          <Badge
            variant={
              !isCalculated ? "warning" : hasSavings ? "success" : "neutral"
            }
          >
            {!isCalculated
              ? "Pricing Unavailable"
              : hasSavings
                ? "Savings Identified"
                : "No Savings Available"}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {hasDraftValidationIssues ? (
          <div
            role="status"
            className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-950"
          >
            <AlertCircle
              className="h-4 w-4 shrink-0 text-amber-700"
              aria-hidden="true"
            />
            <span>
              Pending valid input — showing results for your last valid workload
              configuration.
            </span>
          </div>
        ) : null}

        {/* 5 Results Summary KPIs */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-lg border border-slate-200/90 bg-slate-50/60 p-3.5">
            <p className="text-[11px] font-medium text-slate-500">
              Current Monthly Spend
            </p>
            <p className="mt-1 font-mono text-lg font-semibold text-slate-900">
              {displayedCurrentSpend !== null
                ? formatCurrencyUsd(displayedCurrentSpend)
                : "Unavailable"}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {isPortfolio && portfolio
                ? `${portfolio.calculatedLines} of ${portfolio.totalLines} lines priced`
                : `${formatModelTierLabel(analysis.baseline.tier)} baseline`}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200/90 bg-slate-50/60 p-3.5">
            <p className="text-[11px] font-medium text-slate-500">
              Optimized Monthly Spend
            </p>
            <p className="mt-1 font-mono text-lg font-semibold text-indigo-700">
              {displayedOptimizedSpend !== null
                ? formatCurrencyUsd(displayedOptimizedSpend)
                : "Unavailable"}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-slate-500">
              {isPortfolio && portfolio
                ? `${portfolio.totalLines} combined workload lines`
                : analysis.bestOption
                  ? analysis.bestOption.displayName
                  : "Requires pricing"}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200/90 bg-white p-3.5">
            <p className="text-[11px] font-medium text-slate-500">
              Monthly Savings
            </p>
            <p className="mt-1 font-mono text-lg font-semibold text-emerald-700">
              {displayedMonthlySavings !== null
                ? formatCurrencyUsd(displayedMonthlySavings)
                : "Unavailable"}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {isCalculated ? "All eligible levers" : "Pricing unavailable"}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200/90 bg-white p-3.5">
            <p className="text-[11px] font-medium text-slate-500">
              Annual Savings
            </p>
            <p className="mt-1 font-mono text-lg font-semibold text-emerald-700">
              {displayedAnnualSavings !== null
                ? formatCurrencyUsd(displayedAnnualSavings)
                : "Unavailable"}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {isCalculated ? "12-month projection" : "Pricing unavailable"}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200/90 bg-white p-3.5 sm:col-span-2 lg:col-span-1">
            <div className="flex items-center justify-between gap-1">
              <p className="text-[11px] font-medium text-slate-500">
                Savings %
              </p>
              <TrendingDown
                className="h-3.5 w-3.5 text-emerald-600"
                aria-hidden="true"
              />
            </div>
            <p className="mt-1 font-mono text-lg font-semibold text-slate-900">
              {displayedSavingsPercent !== null
                ? `${displayedSavingsPercent.toFixed(1)}%`
                : "Unavailable"}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {formatCompactNumber(displayedTotalTokens)} tokens/mo
            </p>
          </div>
        </div>

        {isPortfolio && portfolio ? (
          <div className="rounded-lg border border-slate-200/90 bg-slate-50/50 p-3.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-900">
                Per-Workload Line Summary ({portfolio.totalLines} lines)
              </p>
              {portfolio.unavailableLines > 0 ? (
                <span className="text-[11px] font-medium text-amber-700">
                  {portfolio.unavailableLines} line(s) missing verified pricing
                </span>
              ) : null}
            </div>
            <div className="space-y-1.5">
              {portfolio.lines.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200/80 bg-white px-3 py-2 text-[11px]"
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-slate-900">
                      {item.label}
                    </span>{" "}
                    <span className="text-slate-500">
                      ({item.analysis.baseline.displayName} →{" "}
                      {item.analysis.bestOption?.displayName ?? "Unavailable"})
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-3 font-mono">
                    <span className="text-slate-700">
                      {item.analysis.currentMonthlySpendUsd !== null
                        ? formatCurrencyUsd(item.analysis.currentMonthlySpendUsd)
                        : "N/A"}
                    </span>
                    <span className="text-slate-400">→</span>
                    <span className="font-semibold text-indigo-700">
                      {item.analysis.optimizedMonthlySpendUsd !== null
                        ? formatCurrencyUsd(
                            item.analysis.optimizedMonthlySpendUsd,
                          )
                        : "N/A"}
                    </span>
                    <span className="font-semibold text-emerald-700">
                      {item.analysis.monthlySavingsUsd !== null
                        ? `-${formatCurrencyUsd(item.analysis.monthlySavingsUsd)}`
                        : "Unavailable"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* Status / Honest Explanation Banner */}
        {!isCalculated ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-4">
            <div className="flex items-start gap-2.5">
              <ShieldAlert
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                aria-hidden="true"
              />
              <div className="space-y-1 text-xs text-amber-950">
                <p className="font-semibold">
                  Baseline Pricing Unavailable for {analysis.baseline.displayName}
                </p>
                <p className="leading-relaxed text-amber-900">
                  {analysis.baseline.unavailableReason ??
                    analysis.summaryMessage}
                </p>
                <p className="font-mono text-[11px] text-amber-800">
                  Volume computed:{" "}
                  {formatInteger(analysis.baseline.monthlyInputTokens)} input /{" "}
                  {formatInteger(analysis.baseline.monthlyOutputTokens)} output
                  tokens per month.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-slate-200/90 bg-slate-50/80 px-4 py-3">
            <div className="flex items-start gap-2.5">
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600"
                aria-hidden="true"
              />
              <div className="space-y-1 text-xs">
                <p className="font-medium text-slate-900">
                  {analysis.summaryMessage}
                </p>
                <p className="text-[11px] text-slate-500">
                  Monthly volume:{" "}
                  <span className="font-mono text-slate-700">
                    {formatInteger(analysis.baseline.monthlyInputTokens)}
                  </span>{" "}
                  input tokens +{" "}
                  <span className="font-mono text-slate-700">
                    {formatInteger(analysis.baseline.monthlyOutputTokens)}
                  </span>{" "}
                  output tokens.
                  {analysis.bestOption && !analysis.bestOption.isCurrentModel
                    ? " Switching models requires quality and latency validation."
                    : ""}
                </p>
                {analysis.baseline.activeRateBasisLabel &&
                analysis.baseline.activeRateBasisLabel !==
                  "Standard verified rate" ? (
                  <p className="text-[11px] font-medium text-indigo-700">
                    Baseline rate basis:{" "}
                    {analysis.baseline.activeRateBasisLabel}
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        )}

        {isCalculated && analysis.pricingAssumptions.length > 0 ? (
          <div
            aria-label="Pricing assumptions and limitations"
            className="rounded-lg border border-slate-200/90 bg-slate-50/70 px-4 py-3"
          >
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-800">
              <Info
                className="h-3.5 w-3.5 shrink-0 text-slate-500"
                aria-hidden="true"
              />
              <span>Pricing Assumptions &amp; Limitations</span>
            </div>
            <ul className="space-y-1 text-[11px] leading-relaxed text-slate-600">
              {analysis.pricingAssumptions.map((notice) => (
                <li key={`${notice.category}:${notice.title}`}>
                  <strong className="font-medium text-slate-800">
                    {notice.title}:
                  </strong>{" "}
                  {notice.detail}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {/* Recharts Visualizations (lazy-loaded client chunk; lightweight fallback when unavailable) */}
        {isCalculated ? (
          hasSavings ? (
            <DynamicCostCharts analysis={chartAnalysis} />
          ) : (
            <DynamicCostChartsZeroSavings analysis={chartAnalysis} />
          )
        ) : (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/80 p-5 text-center">
            <BarChart3
              className="mx-auto mb-2 h-5 w-5 text-slate-400"
              aria-hidden="true"
            />
            <p className="text-xs font-semibold text-slate-800">
              Cost Charts Unavailable
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Charts require verified pricing for the selected baseline model.
              Unavailable prices are never charted as $0.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
