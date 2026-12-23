import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CostComparisonPanel } from "@/components/analytics/cost-comparison-panel";
import { OptimizationBreakdown } from "@/components/analytics/optimization-breakdown";
import { DEFAULT_WORKLOAD_INPUT } from "@/lib/ai/intake-schema";
import {
  buildLeverSavingsChartData,
  buildSpendComparisonChartData,
  optimizeWorkloadCost,
} from "@/lib/cost-engine";
import { formatCurrencyUsd } from "@/lib/utils/format";

describe("dashboard integration & chart data consistency", () => {
  it("updates live calculations and chart series when workload inputs change", () => {
    const initial = optimizeWorkloadCost(DEFAULT_WORKLOAD_INPUT);
    const updated = optimizeWorkloadCost({
      ...DEFAULT_WORKLOAD_INPUT,
      monthlyRequests: 50_000,
      repeatedPrefixSharePercent: 60,
      batchEligibleSharePercent: 30,
    });

    expect(updated.currentMonthlySpendUsd).toBeGreaterThan(
      initial.currentMonthlySpendUsd ?? 0,
    );

    const spendChart = buildSpendComparisonChartData(updated);
    const leverChart = buildLeverSavingsChartData(updated);

    expect(spendChart).not.toBeNull();
    expect(leverChart).not.toBeNull();
    expect(spendChart![0]!.amountUsd).toBe(
      Math.round(updated.currentMonthlySpendUsd! * 100) / 100,
    );
    expect(spendChart![1]!.amountUsd).toBe(
      Math.round(updated.optimizedMonthlySpendUsd! * 100) / 100,
    );

    const leverSum = leverChart!.reduce((sum, item) => sum + item.savingsUsd, 0);
    expect(leverSum).toBeCloseTo(updated.monthlySavingsUsd!, 1);
    expect(
      leverChart!.find((item) => item.key === "committedCapacity")?.isAssumption,
    ).toBe(true);
  });

  it("renders unavailable state and never displays $0 savings when baseline pricing is unavailable", () => {
    const analysis = optimizeWorkloadCost({
      ...DEFAULT_WORKLOAD_INPUT,
      currentProvider: "together_ai",
      currentModelId: "meta-llama/Llama-4-Scout-17B-16E-Instruct",
    });

    expect(buildSpendComparisonChartData(analysis)).toBeNull();
    expect(buildLeverSavingsChartData(analysis)).toBeNull();

    const summaryHtml = renderToStaticMarkup(
      <CostComparisonPanel
        analysis={analysis}
        hasDraftValidationIssues={false}
      />,
    );
    const breakdownHtml = renderToStaticMarkup(
      <OptimizationBreakdown analysis={analysis} />,
    );

    expect(summaryHtml).toContain("Pricing Unavailable");
    expect(summaryHtml).toContain("Cost Charts Unavailable");
    expect(summaryHtml).not.toContain("$0.00");
    expect(breakdownHtml).toContain(
      "Baseline pricing for the selected model is unavailable",
    );
  });

  it("renders 2-decimal USD summary, quality validation notice, and 20% assumption label for calculated savings", () => {
    const analysis = optimizeWorkloadCost({
      currentProvider: "anthropic",
      currentModelId: "claude-fable-5-2",
      monthlyRequests: 100_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 500,
      taskType: "coding",
      qualityRequirement: "balanced",
      repeatedPrefixSharePercent: 50,
      batchEligibleSharePercent: 25,
    });

    const summaryHtml = renderToStaticMarkup(
      <CostComparisonPanel
        analysis={analysis}
        hasDraftValidationIssues={true}
      />,
    );
    const breakdownHtml = renderToStaticMarkup(
      <OptimizationBreakdown analysis={analysis} />,
    );

    expect(summaryHtml).toContain("Pending valid input");
    expect(summaryHtml).toContain(
      formatCurrencyUsd(analysis.currentMonthlySpendUsd!),
    );
    expect(summaryHtml).toContain(
      formatCurrencyUsd(analysis.optimizedMonthlySpendUsd!),
    );
    expect(summaryHtml).toContain(formatCurrencyUsd(analysis.monthlySavingsUsd!));
    expect(summaryHtml).toContain(formatCurrencyUsd(analysis.annualSavingsUsd!));

    expect(breakdownHtml).toContain("3 Qualified Options");
    expect(breakdownHtml).toContain("Prompt Caching");
    expect(breakdownHtml).toContain("Batch Processing");
    expect(breakdownHtml).toContain("Committed Capacity");
    expect(breakdownHtml).toContain("Assignment assumption");
    expect(breakdownHtml).toContain(
      "require quality and latency validation",
    );
  });

  it("handles zero-savings configurations cleanly in charts and UI", () => {
    const analysis = optimizeWorkloadCost(
      {
        currentProvider: "mistral",
        currentModelId: "mistral-large-latest",
        monthlyRequests: 10_000,
        avgInputTokens: 1_000,
        avgOutputTokens: 500,
        taskType: "chat",
        qualityRequirement: "high",
        repeatedPrefixSharePercent: 0,
        batchEligibleSharePercent: 0,
      },
      {
        enableModelDowngrade: true,
        enablePromptCaching: false,
        enableBatchProcessing: false,
        enableCommittedCapacity: false,
      },
    );

    const leverChart = buildLeverSavingsChartData(analysis);
    expect(leverChart).not.toBeNull();
    expect(leverChart!.every((item) => item.savingsUsd === 0)).toBe(true);

    const summaryHtml = renderToStaticMarkup(
      <CostComparisonPanel
        analysis={analysis}
        hasDraftValidationIssues={false}
      />,
    );
    const breakdownHtml = renderToStaticMarkup(
      <OptimizationBreakdown analysis={analysis} />,
    );

    expect(summaryHtml).toContain("No Savings Available");
    expect(summaryHtml).toContain("$0.00 optimization savings");
    expect(breakdownHtml).toContain("0 Qualified Options");
  });

  it("renders visible pricing assumptions and limitations for DeepSeek peak-rate and Gemini intro schedules", () => {
    const deepseekAnalysis = optimizeWorkloadCost(
      {
        ...DEFAULT_WORKLOAD_INPUT,
        currentProvider: "deepseek",
        currentModelId: "deepseek-flash",
      },
      {
        enableModelDowngrade: false,
        enableCommittedCapacity: false,
      },
    );

    const deepseekHtml = renderToStaticMarkup(
      <CostComparisonPanel
        analysis={deepseekAnalysis}
        hasDraftValidationIssues={false}
      />,
    );

    expect(deepseekHtml).toContain("Pricing Assumptions &amp; Limitations");
    expect(deepseekHtml).toContain("Peak-rate estimation");

    const geminiAnalysis = optimizeWorkloadCost(
      {
        ...DEFAULT_WORKLOAD_INPUT,
        currentProvider: "google_gemini",
        currentModelId: "gemini-3.8-flash",
      },
      {
        enableModelDowngrade: false,
        enableCommittedCapacity: false,
      },
    );

    const geminiHtml = renderToStaticMarkup(
      <CostComparisonPanel
        analysis={geminiAnalysis}
        hasDraftValidationIssues={false}
      />,
    );

    expect(geminiHtml).toContain("Introductory pricing (through 2026-12-31)");
    expect(geminiHtml).toContain("Pricing Assumptions &amp; Limitations");
  });
});
