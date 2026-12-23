import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Info,
  ShieldAlert,
  TrendingDown,
} from "lucide-react";
import { CostCharts } from "@/components/analytics/cost-charts";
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
import {
  formatCompactNumber,
  formatCurrencyUsd,
  formatInteger,
} from "@/lib/utils/format";
import type { CostOptimizationAnalysis } from "@/types";

interface CostComparisonPanelProps {
  analysis: CostOptimizationAnalysis;
  hasDraftValidationIssues: boolean;
}

export function CostComparisonPanel({
  analysis,
  hasDraftValidationIssues,
}: CostComparisonPanelProps) {
  const isCalculated = analysis.status === "calculated";
  const hasSavings =
    isCalculated &&
    analysis.monthlySavingsUsd !== null &&
    analysis.monthlySavingsUsd > 0;

  return (
    <Card id="workload-summary" className="h-full">
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <CardTitle>Live Cost &amp; Optimization Summary</CardTitle>
          </div>
          <CardDescription>
            Deterministic calculations updated live from verified official rate
            cards for{" "}
            <span className="font-medium text-slate-700">
              {analysis.baseline.providerName} · {analysis.baseline.displayName}
            </span>
            .
          </CardDescription>
        </div>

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
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <div className="rounded-lg border border-slate-200/90 bg-slate-50/60 p-3.5">
            <p className="text-[11px] font-medium text-slate-500">
              Current Monthly Spend
            </p>
            <p className="mt-1 font-mono text-lg font-semibold text-slate-900">
              {analysis.currentMonthlySpendUsd !== null
                ? formatCurrencyUsd(analysis.currentMonthlySpendUsd)
                : "Unavailable"}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {formatModelTierLabel(analysis.baseline.tier)} baseline
            </p>
          </div>

          <div className="rounded-lg border border-slate-200/90 bg-slate-50/60 p-3.5">
            <p className="text-[11px] font-medium text-slate-500">
              Optimized Monthly Spend
            </p>
            <p className="mt-1 font-mono text-lg font-semibold text-indigo-700">
              {analysis.optimizedMonthlySpendUsd !== null
                ? formatCurrencyUsd(analysis.optimizedMonthlySpendUsd)
                : "Unavailable"}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-slate-500">
              {analysis.bestOption
                ? analysis.bestOption.displayName
                : "Requires pricing"}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200/90 bg-white p-3.5">
            <p className="text-[11px] font-medium text-slate-500">
              Monthly Savings
            </p>
            <p className="mt-1 font-mono text-lg font-semibold text-emerald-700">
              {analysis.monthlySavingsUsd !== null
                ? formatCurrencyUsd(analysis.monthlySavingsUsd)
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
              {analysis.annualSavingsUsd !== null
                ? formatCurrencyUsd(analysis.annualSavingsUsd)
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
              {analysis.savingsPercent !== null
                ? `${analysis.savingsPercent.toFixed(1)}%`
                : "Unavailable"}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {formatCompactNumber(
                analysis.baseline.monthlyInputTokens +
                  analysis.baseline.monthlyOutputTokens,
              )}{" "}
              tokens/mo
            </p>
          </div>
        </div>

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

        {/* Recharts Visualizations */}
        <CostCharts analysis={analysis} />
      </CardContent>
    </Card>
  );
}
