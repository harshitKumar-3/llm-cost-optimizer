import { optimizeWorkloadCost } from "@/lib/cost-engine/calculator";
import type { CostOptimizationAnalysis, WorkloadInput } from "@/types";

export const MAX_WORKLOAD_LINES = 10;

export interface WorkloadLine {
  id: string;
  label: string;
  workload: WorkloadInput;
}

export interface EvaluatedWorkloadLine {
  id: string;
  label: string;
  workload: WorkloadInput;
  analysis: CostOptimizationAnalysis;
}

export interface PortfolioOptimizationSummary {
  lines: EvaluatedWorkloadLine[];
  totalLines: number;
  calculatedLines: number;
  unavailableLines: number;
  totalCurrentMonthlySpendUsd: number | null;
  totalOptimizedMonthlySpendUsd: number | null;
  totalMonthlySavingsUsd: number | null;
  totalAnnualSavingsUsd: number | null;
  totalSavingsPercent: number | null;
  totalMonthlyInputTokens: number;
  totalMonthlyOutputTokens: number;
  aggregatedLeverSavingsUsd: {
    modelDowngrade: number;
    promptCaching: number;
    batchProcessing: number;
    committedCapacity: number;
  };
}

function roundCents(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Evaluates each workload line independently via `optimizeWorkloadCost` and aggregates
 * portfolio totals across all lines without cross-line double-counting.
 */
export function optimizeWorkloadPortfolio(
  lines: readonly WorkloadLine[],
): PortfolioOptimizationSummary {
  const evaluated: EvaluatedWorkloadLine[] = lines.map((line) => ({
    id: line.id,
    label: line.label,
    workload: line.workload,
    analysis: optimizeWorkloadCost(line.workload),
  }));

  let calculatedLines = 0;
  let unavailableLines = 0;
  let sumCurrent = 0;
  let sumOptimized = 0;
  let sumSavings = 0;
  let totalMonthlyInputTokens = 0;
  let totalMonthlyOutputTokens = 0;
  let sumDowngrade = 0;
  let sumCaching = 0;
  let sumBatch = 0;
  let sumCommitted = 0;

  for (const item of evaluated) {
    const a = item.analysis;
    totalMonthlyInputTokens += a.baseline.monthlyInputTokens;
    totalMonthlyOutputTokens += a.baseline.monthlyOutputTokens;

    if (
      a.status === "calculated" &&
      a.currentMonthlySpendUsd !== null &&
      a.optimizedMonthlySpendUsd !== null &&
      a.monthlySavingsUsd !== null
    ) {
      calculatedLines += 1;
      sumCurrent += a.currentMonthlySpendUsd;
      sumOptimized += a.optimizedMonthlySpendUsd;
      sumSavings += a.monthlySavingsUsd;

      if (a.perLeverSavings) {
        sumDowngrade += a.perLeverSavings.modelDowngradeUsd;
        sumCaching += a.perLeverSavings.promptCachingUsd;
        sumBatch += a.perLeverSavings.batchProcessingUsd;
        sumCommitted += a.perLeverSavings.committedCapacityUsd;
      }
    } else {
      unavailableLines += 1;
    }
  }

  const hasCalculated = calculatedLines > 0;
  const totalCurrentMonthlySpendUsd = hasCalculated
    ? roundCents(sumCurrent)
    : null;
  const totalOptimizedMonthlySpendUsd = hasCalculated
    ? roundCents(sumOptimized)
    : null;
  const totalMonthlySavingsUsd = hasCalculated
    ? roundCents(Math.max(0, sumSavings))
    : null;
  const totalAnnualSavingsUsd =
    totalMonthlySavingsUsd !== null
      ? roundCents(totalMonthlySavingsUsd * 12)
      : null;
  const totalSavingsPercent =
    totalCurrentMonthlySpendUsd !== null &&
    totalCurrentMonthlySpendUsd > 0 &&
    totalMonthlySavingsUsd !== null
      ? Math.round((totalMonthlySavingsUsd / totalCurrentMonthlySpendUsd) * 1000) /
        10
      : hasCalculated
        ? 0
        : null;

  return {
    lines: evaluated,
    totalLines: evaluated.length,
    calculatedLines,
    unavailableLines,
    totalCurrentMonthlySpendUsd,
    totalOptimizedMonthlySpendUsd,
    totalMonthlySavingsUsd,
    totalAnnualSavingsUsd,
    totalSavingsPercent,
    totalMonthlyInputTokens,
    totalMonthlyOutputTokens,
    aggregatedLeverSavingsUsd: {
      modelDowngrade: roundCents(sumDowngrade),
      promptCaching: roundCents(sumCaching),
      batchProcessing: roundCents(sumBatch),
      committedCapacity: roundCents(sumCommitted),
    },
  };
}
