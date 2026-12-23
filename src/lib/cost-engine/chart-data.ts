import type { CostOptimizationAnalysis } from "@/types";

export interface SpendComparisonDatum {
  name: string;
  amountUsd: number;
  fill: string;
}

export interface LeverSavingsDatum {
  key: "modelDowngrade" | "promptCaching" | "batchProcessing" | "committedCapacity";
  name: string;
  savingsUsd: number;
  isAssumption: boolean;
  fill: string;
}

function roundToCents(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Derives baseline vs optimized monthly spend chart data directly from
 * `CostOptimizationAnalysis`. Returns null when baseline pricing is unavailable.
 */
export function buildSpendComparisonChartData(
  analysis: CostOptimizationAnalysis,
): SpendComparisonDatum[] | null {
  if (
    analysis.status !== "calculated" ||
    analysis.currentMonthlySpendUsd === null ||
    analysis.optimizedMonthlySpendUsd === null
  ) {
    return null;
  }

  return [
    {
      name: "Current Spend",
      amountUsd: roundToCents(analysis.currentMonthlySpendUsd),
      fill: "#64748b",
    },
    {
      name: "Optimized Spend",
      amountUsd: roundToCents(analysis.optimizedMonthlySpendUsd),
      fill: "#4f46e5",
    },
  ];
}

/**
 * Derives per-lever savings chart data directly from `CostOptimizationAnalysis`.
 * Returns null when baseline pricing is unavailable.
 */
export function buildLeverSavingsChartData(
  analysis: CostOptimizationAnalysis,
): LeverSavingsDatum[] | null {
  if (analysis.status !== "calculated" || !analysis.perLeverSavings) {
    return null;
  }

  const levers = analysis.perLeverSavings;

  return [
    {
      key: "modelDowngrade",
      name: "Model Downgrade",
      savingsUsd: roundToCents(levers.modelDowngradeUsd),
      isAssumption: false,
      fill: "#4f46e5",
    },
    {
      key: "promptCaching",
      name: "Prompt Caching",
      savingsUsd: roundToCents(levers.promptCachingUsd),
      isAssumption: false,
      fill: "#0284c7",
    },
    {
      key: "batchProcessing",
      name: "Batch API",
      savingsUsd: roundToCents(levers.batchProcessingUsd),
      isAssumption: false,
      fill: "#059669",
    },
    {
      key: "committedCapacity",
      name: "Committed (20%*)",
      savingsUsd: roundToCents(levers.committedCapacityUsd),
      isAssumption: true,
      fill: "#d97706",
    },
  ];
}
