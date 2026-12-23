import {
  AlertTriangle,
  Clock3,
  Cpu,
  ExternalLink,
  Layers,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatModelTierLabel } from "@/lib/models/pricing-registry";
import {
  formatCompactNumber,
  formatCurrencyUsd,
  formatInteger,
} from "@/lib/utils/format";
import type { CostOptimizationAnalysis } from "@/types";

interface OptimizationBreakdownProps {
  analysis: CostOptimizationAnalysis;
}

export function OptimizationBreakdown({
  analysis,
}: OptimizationBreakdownProps) {
  const best = analysis.bestOption;
  const workload = analysis.workload;
  const isCalculated = analysis.status === "calculated" && best !== null;

  const cachingReason = best?.unavailableLeverReasons.find((r) =>
    /cached-input|cached input|cache-write/i.test(r),
  );
  const batchReason = best?.unavailableLeverReasons.find((r) =>
    /batch/i.test(r),
  );

  const cachingAvailable =
    isCalculated && !cachingReason && workload.repeatedPrefixSharePercent > 0;
  const batchAvailable =
    isCalculated && !batchReason && workload.batchEligibleSharePercent > 0;
  const committedApplied =
    isCalculated && best.committedCapacityAssumption.applied;

  return (
    <section
      id="optimization-breakdown"
      aria-label="Optimization breakdown and alternatives"
      className="space-y-6"
    >
      {/* Model Alternatives (up to 3) */}
      <Card>
        <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              <CardTitle>Model Downgrade &amp; Alternative Options</CardTitle>
            </div>
            <CardDescription>
              Up to 3 active, verified models eligible for your quality
              requirement (
              <span className="font-medium text-slate-700">
                {workload.qualityRequirement}
              </span>
              ) that reduce total monthly spend.
            </CardDescription>
          </div>
          <Badge variant="neutral">
            {analysis.topAlternatives.length} Qualified Option
            {analysis.topAlternatives.length === 1 ? "" : "s"}
          </Badge>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-lg border border-amber-200/90 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-950">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
              aria-hidden="true"
            />
            <p>
              Alternative model options are ranked by verified cost under your
              selected tier constraints. They do{" "}
              <strong className="font-semibold">not</strong> guarantee
              equivalent output quality and require quality and latency
              validation against your workload before switching.
            </p>
          </div>

          {!isCalculated ? (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center text-xs text-slate-600">
              Baseline pricing for the selected model is unavailable, so model
              downgrade savings cannot be calculated.
            </div>
          ) : analysis.topAlternatives.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center text-xs text-slate-600">
              No active, verified lower-cost alternatives qualify for{" "}
              <strong className="font-medium text-slate-800">
                {analysis.baseline.displayName}
              </strong>{" "}
              under your{" "}
              <strong className="font-medium text-slate-800">
                {workload.qualityRequirement}
              </strong>{" "}
              quality requirement.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {analysis.topAlternatives.map((option, index) => (
                <div
                  key={option.modelId}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200/90 bg-slate-50/50 p-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600">
                          Option #{index + 1} · {option.providerName}
                        </p>
                        <h3 className="truncate text-sm font-semibold text-slate-900">
                          {option.displayName}
                        </h3>
                        <p className="truncate font-mono text-[11px] text-slate-500">
                          {option.modelId}
                        </p>
                      </div>
                      <Badge variant="accent">
                        {formatModelTierLabel(option.tier)}
                      </Badge>
                    </div>

                    <dl className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200/80 bg-white p-3 text-xs">
                      <div>
                        <dt className="text-[11px] text-slate-500">
                          Optimized / mo
                        </dt>
                        <dd className="font-mono font-semibold text-slate-900">
                          {formatCurrencyUsd(option.optimizedMonthlyCostUsd)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-slate-500">
                          Monthly Savings
                        </dt>
                        <dd className="font-mono font-semibold text-emerald-700">
                          {formatCurrencyUsd(option.monthlySavingsUsd)} (
                          {option.savingsPercent.toFixed(1)}%)
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-slate-500">
                          Model Switch Alone
                        </dt>
                        <dd className="font-mono text-slate-700">
                          {formatCurrencyUsd(
                            option.perLeverSavings.modelDowngradeUsd,
                          )}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-slate-500">
                          Annual Savings
                        </dt>
                        <dd className="font-mono text-slate-700">
                          {formatCurrencyUsd(option.annualSavingsUsd)}
                        </dd>
                      </div>
                    </dl>

                    <p className="text-[11px] leading-relaxed text-slate-600">
                      {option.qualityValidationNote}
                    </p>
                    {option.activeRateBasisLabel !==
                    "Standard verified rate" ? (
                      <p className="rounded border border-amber-200/80 bg-amber-50/70 px-2 py-1 text-[10px] font-medium text-amber-950">
                        Rate basis: {option.activeRateBasisLabel}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-slate-200/70 pt-2.5 text-[11px] text-slate-500">
                    <span>Verified {option.verifiedAt}</span>
                    <a
                      href={option.pricingSourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:text-indigo-700"
                    >
                      <span>Rate Card</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Per-Lever Optimization Breakdown */}
      <Card>
        <CardHeader>
          <CardTitle>Per-Lever Optimization Breakdown</CardTitle>
          <CardDescription>
            {isCalculated
              ? `Disjoint token and spend allocation for the best option (${best.displayName}) — no token bucket is discounted twice.`
              : "Per-lever savings require verified baseline model pricing."}
          </CardDescription>
        </CardHeader>

        <CardContent>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {/* Prompt Caching */}
            <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200/90 bg-white p-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <Layers
                      className="h-4 w-4 text-sky-600"
                      aria-hidden="true"
                    />
                    <span>Prompt Caching</span>
                  </span>
                  <Badge
                    variant={
                      !isCalculated || cachingReason
                        ? "warning"
                        : cachingAvailable
                          ? "success"
                          : "neutral"
                    }
                  >
                    {!isCalculated
                      ? "Unavailable"
                      : cachingReason
                        ? "Unsupported"
                        : cachingAvailable
                          ? "Available"
                          : "0% Share"}
                  </Badge>
                </div>

                <p className="font-mono text-xl font-semibold text-slate-900">
                  {isCalculated
                    ? formatCurrencyUsd(best.perLeverSavings.promptCachingUsd)
                    : "Unavailable"}
                  {isCalculated ? (
                    <span className="ml-1 text-xs font-normal text-slate-500">
                      / mo
                    </span>
                  ) : null}
                </p>

                <p className="text-[11px] text-slate-600">
                  Eligible share:{" "}
                  <strong className="font-mono font-medium text-slate-800">
                    {workload.repeatedPrefixSharePercent}%
                  </strong>{" "}
                  of input tokens (
                  <span className="font-mono">
                    {isCalculated
                      ? formatCompactNumber(
                          best.tokenAllocation.cachedInputTokens,
                        )
                      : "—"}
                  </span>{" "}
                  tokens/mo)
                </p>
              </div>

              <p className="border-t border-slate-100 pt-2.5 text-[11px] leading-relaxed text-slate-500">
                {cachingReason
                  ? cachingReason
                  : "Applied strictly to repeated-prefix input tokens when net cache pricing is verified without unmodeled cache-write surcharges."}
              </p>
            </div>

            {/* Batch Processing */}
            <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200/90 bg-white p-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <Clock3
                      className="h-4 w-4 text-emerald-600"
                      aria-hidden="true"
                    />
                    <span>Batch Processing</span>
                  </span>
                  <Badge
                    variant={
                      !isCalculated || batchReason
                        ? "warning"
                        : batchAvailable
                          ? "success"
                          : "neutral"
                    }
                  >
                    {!isCalculated
                      ? "Unavailable"
                      : batchReason
                        ? "Unsupported"
                        : batchAvailable
                          ? "Available"
                          : "0% Share"}
                  </Badge>
                </div>

                <p className="font-mono text-xl font-semibold text-slate-900">
                  {isCalculated
                    ? formatCurrencyUsd(best.perLeverSavings.batchProcessingUsd)
                    : "Unavailable"}
                  {isCalculated ? (
                    <span className="ml-1 text-xs font-normal text-slate-500">
                      / mo
                    </span>
                  ) : null}
                </p>

                <p className="text-[11px] text-slate-600">
                  Eligible share:{" "}
                  <strong className="font-mono font-medium text-slate-800">
                    {workload.batchEligibleSharePercent}%
                  </strong>{" "}
                  of workload (
                  <span className="font-mono">
                    {isCalculated
                      ? formatInteger(
                          best.tokenAllocation.batchEligibleRequests,
                        )
                      : "—"}
                  </span>{" "}
                  async reqs/mo)
                </p>
              </div>

              <p className="border-t border-slate-100 pt-2.5 text-[11px] leading-relaxed text-slate-500">
                {batchReason
                  ? batchReason
                  : "Uses official Batch API rates on remaining uncached input and output tokens only, avoiding double-counting with cached inputs."}
              </p>
            </div>

            {/* Committed Capacity (Assumed 20%) */}
            <div className="flex flex-col justify-between gap-3 rounded-xl border border-amber-200/80 bg-amber-50/30 p-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <ShieldCheck
                      className="h-4 w-4 text-amber-600"
                      aria-hidden="true"
                    />
                    <span>Committed Capacity</span>
                  </span>
                  <Badge variant={committedApplied ? "warning" : "neutral"}>
                    {!isCalculated
                      ? "Unavailable"
                      : committedApplied
                        ? "Assumed 20%"
                        : "No Residual Spend"}
                  </Badge>
                </div>

                <p className="font-mono text-xl font-semibold text-slate-900">
                  {isCalculated
                    ? formatCurrencyUsd(
                        best.perLeverSavings.committedCapacityUsd,
                      )
                    : "Unavailable"}
                  {isCalculated ? (
                    <span className="ml-1 text-xs font-normal text-slate-500">
                      / mo
                    </span>
                  ) : null}
                </p>

                <p className="text-[11px] text-slate-600">
                  Eligible remaining spend:{" "}
                  <strong className="font-mono font-medium text-slate-800">
                    {isCalculated
                      ? formatCurrencyUsd(
                          best.committedCapacityAssumption
                            .eligibleRemainingSpendUsd,
                        )
                      : "Unavailable"}
                  </strong>
                </p>
              </div>

              <p className="border-t border-amber-200/60 pt-2.5 text-[11px] leading-relaxed text-amber-950">
                <strong>Assignment assumption (not an official rate):</strong>{" "}
                Applies a 20% discount only to remaining standard-rate real-time
                spend after caching and batching.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
