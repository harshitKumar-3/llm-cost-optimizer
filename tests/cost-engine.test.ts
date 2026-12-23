import { describe, expect, it } from "vitest";
import {
  calculateBaselineSpendForModel,
  calculateMonthlyTokenVolume,
  optimizeWorkloadCost,
} from "@/lib/cost-engine";
import { getModelById } from "@/lib/models/pricing-registry";
import { formatCompactNumber, formatCurrencyUsd } from "@/lib/utils/format";
import type { ModelCatalogEntry, ModelPricingEntry, WorkloadInput } from "@/types";

function makeWorkload(overrides: Partial<WorkloadInput> = {}): WorkloadInput {
  return {
    currentProvider: "openai",
    currentModelId: "gpt-5.4",
    monthlyRequests: 100_000,
    avgInputTokens: 1_000,
    avgOutputTokens: 500,
    taskType: "coding",
    qualityRequirement: "balanced",
    repeatedPrefixSharePercent: 0,
    batchEligibleSharePercent: 0,
    ...overrides,
  };
}

describe("calculateMonthlyTokenVolume", () => {
  it("calculates monthly token, cached-prefix, and batch-eligible volumes", () => {
    const result = calculateMonthlyTokenVolume({
      monthlyRequests: 10_000,
      avgInputTokens: 500,
      avgOutputTokens: 200,
      repeatedPrefixSharePercent: 20,
      batchEligibleSharePercent: 35,
    });

    expect(result).toEqual({
      monthlyInputTokens: 5_000_000,
      monthlyOutputTokens: 2_000_000,
      monthlyTotalTokens: 7_000_000,
      repeatedPrefixInputTokens: 1_000_000,
      uncachedInputTokens: 4_000_000,
      batchEligibleRequests: 3_500,
      realtimeRequests: 6_500,
    });
  });
});

describe("deterministic cost calculation engine", () => {
  it("1. computes exact baseline input and output spend from official rates", () => {
    // gpt-5.4: $2.50 / 1M input, $15.00 / 1M output
    // 100,000 reqs * 1,000 in = 100M tokens ($250.00)
    // 100,000 reqs * 500 out = 50M tokens ($750.00)
    const model = getModelById("gpt-5.4") as ModelPricingEntry;
    const baseline = calculateBaselineSpendForModel(makeWorkload(), model);

    expect(baseline).toEqual({
      monthlyInputTokens: 100_000_000,
      monthlyOutputTokens: 50_000_000,
      monthlyInputCostUsd: 250,
      monthlyOutputCostUsd: 750,
      monthlyTotalCostUsd: 1000,
    });
  });

  it("2. applies prompt caching savings only to the repeated-prefix share of input tokens", () => {
    // 50% of 100M input tokens = 50M cached at $0.25/1M instead of $2.50/1M => saves 50 * $2.25 = $112.50
    const analysis = optimizeWorkloadCost(
      makeWorkload({ repeatedPrefixSharePercent: 50 }),
      {
        enableModelDowngrade: false,
        enablePromptCaching: true,
        enableBatchProcessing: false,
        enableCommittedCapacity: false,
      },
    );

    expect(analysis.status).toBe("calculated");
    expect(analysis.currentMonthlySpendUsd).toBe(1000);
    expect(analysis.perLeverSavings?.promptCachingUsd).toBe(112.5);
    expect(analysis.perLeverSavings?.batchProcessingUsd).toBe(0);
    expect(analysis.perLeverSavings?.committedCapacityUsd).toBe(0);
    expect(analysis.optimizedMonthlySpendUsd).toBe(887.5);
    expect(analysis.sameModelOptimization?.tokenAllocation.cachedInputTokens).toBe(
      50_000_000,
    );
  });

  it("3. applies batch processing savings only to the batch-eligible share using official batch rates", () => {
    // 40% batch share on baseline $1000 (0% caching) => 40% of $1000 at 50% off = $200.00 savings
    const analysis = optimizeWorkloadCost(
      makeWorkload({ batchEligibleSharePercent: 40 }),
      {
        enableModelDowngrade: false,
        enablePromptCaching: false,
        enableBatchProcessing: true,
        enableCommittedCapacity: false,
      },
    );

    expect(analysis.perLeverSavings?.batchProcessingUsd).toBe(200);
    expect(analysis.optimizedMonthlySpendUsd).toBe(800);
    expect(analysis.annualSavingsUsd).toBe(2400);
    expect(analysis.savingsPercent).toBe(20);
  });

  it("4. applies the assumed 20% committed-capacity discount only to eligible remaining spend", () => {
    const analysis = optimizeWorkloadCost(makeWorkload(), {
      enableModelDowngrade: false,
      enablePromptCaching: false,
      enableBatchProcessing: false,
      enableCommittedCapacity: true,
    });

    expect(analysis.perLeverSavings?.committedCapacityUsd).toBe(200);
    expect(analysis.optimizedMonthlySpendUsd).toBe(800);
    expect(analysis.committedCapacityAssumption?.applied).toBe(true);
    expect(
      analysis.committedCapacityAssumption?.isOfficialProviderDiscount,
    ).toBe(false);
    expect(analysis.committedCapacityAssumption?.discountPercent).toBe(20);
    expect(analysis.committedCapacityAssumption?.label).toMatch(/assumption/i);
  });

  it("5. combines all optimization levers and produces top 3 valid downgrade options", () => {
    // Baseline: claude-fable-5-2 ($8 in / $40 out) -> 100M in ($800) + 50M out ($2000) = $2800
    // Quality: balanced => eligible tiers: flagship + mid-tier
    const analysis = optimizeWorkloadCost(
      makeWorkload({
        currentProvider: "anthropic",
        currentModelId: "claude-fable-5-2",
        qualityRequirement: "balanced",
        repeatedPrefixSharePercent: 50,
        batchEligibleSharePercent: 25,
      }),
    );

    expect(analysis.status).toBe("calculated");
    expect(analysis.currentMonthlySpendUsd).toBe(2800);
    expect(analysis.topAlternatives.length).toBe(3);
    expect(analysis.bestOption).not.toBeNull();
    expect(analysis.monthlySavingsUsd).toBeGreaterThan(0);

    for (const alt of analysis.topAlternatives) {
      expect(["flagship", "mid-tier"]).toContain(alt.tier);
      expect(["active", "preview"]).toContain(alt.availabilityStatus);
      expect(alt.optimizedMonthlyCostUsd).toBeLessThan(2800);
      expect(alt.qualityValidationNote).toMatch(/quality/i);
    }
  });

  it("6. prevents double-counting when repeated-prefix and batch share are both 100%", () => {
    // Baseline on gpt-5.4: $250 in + $750 out = $1000
    // Step 2 (Caching 100% of input): 100M * ($2.50 - $0.25)/1M = $225.00 savings (cached input cost = $25.00)
    // Step 3 (Batch 100% of uncached input [0] + output [50M]): 50M * ($15.00 - $7.50)/1M = $375.00 savings (batch output cost = $375.00)
    // Step 4 (Committed 20% on remaining undiscounted spend [$0]): $0 savings
    // Final optimized cost: $25 + $375 = $400 (never 0, never negative!)
    const analysis = optimizeWorkloadCost(
      makeWorkload({
        repeatedPrefixSharePercent: 100,
        batchEligibleSharePercent: 100,
      }),
      {
        enableModelDowngrade: false,
        enablePromptCaching: true,
        enableBatchProcessing: true,
        enableCommittedCapacity: true,
      },
    );

    expect(analysis.currentMonthlySpendUsd).toBe(1000);
    expect(analysis.perLeverSavings).toEqual({
      modelDowngradeUsd: 0,
      promptCachingUsd: 225,
      batchProcessingUsd: 375,
      committedCapacityUsd: 0,
    });
    expect(analysis.optimizedMonthlySpendUsd).toBe(400);
    expect(analysis.monthlySavingsUsd).toBe(600);
    expect(
      analysis.sameModelOptimization?.committedCapacityAssumption
        .eligibleRemainingSpendUsd,
    ).toBe(0);
    expect(
      (analysis.optimizedMonthlySpendUsd ?? 0) +
        (analysis.perLeverSavings?.modelDowngradeUsd ?? 0) +
        (analysis.perLeverSavings?.promptCachingUsd ?? 0) +
        (analysis.perLeverSavings?.batchProcessingUsd ?? 0) +
        (analysis.perLeverSavings?.committedCapacityUsd ?? 0),
    ).toBe(1000);
  });

  it("7. handles missing baseline pricing as unavailable rather than zero", () => {
    const analysis = optimizeWorkloadCost(
      makeWorkload({
        currentProvider: "together_ai",
        currentModelId: "meta-llama/Llama-4-Scout-17B-16E-Instruct",
        qualityRequirement: "cost-efficient",
      }),
    );

    expect(analysis.status).toBe("baseline_unavailable");
    expect(analysis.baseline.status).toBe("unavailable");
    expect(analysis.baseline.availabilityStatus).toBe("unavailable");
    expect(analysis.currentMonthlySpendUsd).toBeNull();
    expect(analysis.optimizedMonthlySpendUsd).toBeNull();
    expect(analysis.monthlySavingsUsd).toBeNull();
    expect(analysis.annualSavingsUsd).toBeNull();
    expect(analysis.savingsPercent).toBeNull();
    expect(analysis.unavailableReasons.length).toBeGreaterThan(0);

    // Verified Qwen/Qwen3.5-9B calculates real baseline spend without treating missing cache/batch as zero savings
    const qwenVerified = optimizeWorkloadCost(
      makeWorkload({
        currentProvider: "together_ai",
        currentModelId: "Qwen/Qwen3.5-9B",
        monthlyRequests: 10_000,
        avgInputTokens: 1_000,
        avgOutputTokens: 1_000,
        qualityRequirement: "cost-efficient",
      }),
      {
        enableModelDowngrade: false,
        enablePromptCaching: false,
        enableBatchProcessing: false,
        enableCommittedCapacity: false,
      },
    );
    expect(qwenVerified.status).toBe("calculated");
    // 10M * $0.17 + 10M * $0.25 = $1.70 + $2.50 = $4.20
    expect(qwenVerified.currentMonthlySpendUsd).toBe(4.2);
  });

  it("8. skips unsupported caching and batch levers with clear unavailable reasons", () => {
    // mistral-small-latest lacks cached pricing; deepseek-flash lacks batch pricing
    const mistralAnalysis = optimizeWorkloadCost(
      makeWorkload({
        currentProvider: "mistral",
        currentModelId: "mistral-small-latest",
        repeatedPrefixSharePercent: 60,
        batchEligibleSharePercent: 0,
      }),
      {
        enableModelDowngrade: false,
        enablePromptCaching: true,
        enableBatchProcessing: false,
        enableCommittedCapacity: false,
      },
    );

    expect(mistralAnalysis.perLeverSavings?.promptCachingUsd).toBe(0);
    expect(mistralAnalysis.unavailableReasons.join(" ")).toMatch(
      /cached-input pricing/i,
    );

    const deepseekAnalysis = optimizeWorkloadCost(
      makeWorkload({
        currentProvider: "deepseek",
        currentModelId: "deepseek-flash",
        repeatedPrefixSharePercent: 0,
        batchEligibleSharePercent: 50,
      }),
      {
        enableModelDowngrade: false,
        enablePromptCaching: false,
        enableBatchProcessing: true,
        enableCommittedCapacity: false,
      },
    );

    expect(deepseekAnalysis.perLeverSavings?.batchProcessingUsd).toBe(0);
    expect(deepseekAnalysis.unavailableReasons.join(" ")).toMatch(
      /Batch API pricing/i,
    );
  });

  it("9. handles zero output tokens cleanly without NaN or errors", () => {
    // gpt-5.4: 100M input at $2.50/1M = $250.00; 0 output = $0.00
    const analysis = optimizeWorkloadCost(
      makeWorkload({
        avgOutputTokens: 0,
      }),
      {
        enableModelDowngrade: false,
        enablePromptCaching: false,
        enableBatchProcessing: false,
        enableCommittedCapacity: false,
      },
    );

    expect(analysis.baseline.monthlyOutputTokens).toBe(0);
    expect(analysis.baseline.monthlyOutputCostUsd).toBe(0);
    expect(analysis.currentMonthlySpendUsd).toBe(250);
    expect(analysis.optimizedMonthlySpendUsd).toBe(250);
    expect(analysis.monthlySavingsUsd).toBe(0);
  });

  it("10. handles no-savings scenarios honestly without forcing 3 alternatives or negative savings", () => {
    // mistral-large-latest is the lowest-cost active flagship ($0.70 in / $2.10 out).
    // With qualityRequirement: high (flagship only) and all optimization levers off,
    // no cheaper valid flagship alternatives exist.
    const analysis = optimizeWorkloadCost(
      makeWorkload({
        currentProvider: "mistral",
        currentModelId: "mistral-large-latest",
        qualityRequirement: "high",
      }),
      {
        enableModelDowngrade: true,
        enablePromptCaching: false,
        enableBatchProcessing: false,
        enableCommittedCapacity: false,
      },
    );

    expect(analysis.topAlternatives).toHaveLength(0);
    expect(analysis.monthlySavingsUsd).toBe(0);
    expect(analysis.annualSavingsUsd).toBe(0);
    expect(analysis.savingsPercent).toBe(0);
    expect(analysis.optimizedMonthlySpendUsd).toBe(
      analysis.currentMonthlySpendUsd,
    );
    expect(analysis.unavailableReasons.length).toBeGreaterThan(0);
  });

  it("11. never silently treats optimized cost as zero when tokens are non-zero and handles very large workloads", () => {
    // 100,000,000 requests * 10,000 input tokens = 1e12 input tokens (1,000,000M tokens)
    const analysis = optimizeWorkloadCost(
      makeWorkload({
        monthlyRequests: 100_000_000,
        avgInputTokens: 10_000,
        avgOutputTokens: 1_000,
        repeatedPrefixSharePercent: 100,
        batchEligibleSharePercent: 100,
      }),
      {
        enableModelDowngrade: false,
        enablePromptCaching: true,
        enableBatchProcessing: true,
        enableCommittedCapacity: true,
      },
    );

    // gpt-5.4: 1,000,000M * $2.50 = $2,500,000 + 100,000M * $15.00 = $1,500,000 => $4,000,000
    // Optimized: 1,000,000M * $0.25 = $250,000 + 100,000M * $7.50 = $750,000 => $1,000,000
    expect(analysis.currentMonthlySpendUsd).toBe(4_000_000);
    expect(analysis.optimizedMonthlySpendUsd).toBe(1_000_000);
    expect(analysis.monthlySavingsUsd).toBe(3_000_000);
    expect(analysis.optimizedMonthlySpendUsd).toBeGreaterThan(0);
  });

  it("12. never recommends deprecated models and never shows negative savings when candidate cost exceeds baseline", () => {
    // Baseline on deprecated gpt-5.4-nano ($0.20 in / $1.25 out) with qualityRequirement: cost-efficient
    const analysis = optimizeWorkloadCost(
      makeWorkload({
        currentProvider: "openai",
        currentModelId: "gpt-5.4-nano",
        qualityRequirement: "cost-efficient",
      }),
      {
        enableModelDowngrade: true,
        enablePromptCaching: false,
        enableBatchProcessing: false,
        enableCommittedCapacity: false,
      },
    );

    expect(analysis.baseline.availabilityStatus).toBe("deprecated");
    expect(
      analysis.topAlternatives.some((alt) => alt.modelId === "gpt-5.4-nano"),
    ).toBe(false);
    expect(analysis.unavailableReasons.join(" ")).toMatch(/Deprecated/i);

    // Synthetic fixture where candidate has higher standard and optimized cost than baseline
    const expensiveCatalog: ModelCatalogEntry[] = [
      {
        id: "cheap-base",
        provider: "openai",
        displayName: "Cheap Base",
        tier: "small-efficient",
        providerTierLabel: "Small",
        availabilityStatus: "active",
        recommendedForNewWorkloads: true,
        contextWindowTokens: 100_000,
        summary: "Cheap baseline fixture",
        docsUrl: "https://openai.com",
        pricing: {
          status: "verified",
          currency: "USD",
          inputPerMillionUsd: 0.1,
          outputPerMillionUsd: 0.2,
          cachedInputPerMillionUsd: null,
          batchSupported: false,
          batchDiscountPercent: null,
          batchInputPerMillionUsd: null,
          batchOutputPerMillionUsd: null,
          pricingSourceUrl: "https://openai.com",
          verifiedAt: "2026-12-23",
        },
      },
      {
        id: "pricier-alt",
        provider: "anthropic",
        displayName: "Pricier Alt",
        tier: "small-efficient",
        providerTierLabel: "Small",
        availabilityStatus: "active",
        recommendedForNewWorkloads: true,
        contextWindowTokens: 100_000,
        summary: "More expensive alternative fixture",
        docsUrl: "https://anthropic.com",
        pricing: {
          status: "verified",
          currency: "USD",
          inputPerMillionUsd: 1.0,
          outputPerMillionUsd: 2.0,
          cachedInputPerMillionUsd: 0.5,
          batchSupported: true,
          batchDiscountPercent: 50,
          batchInputPerMillionUsd: 0.5,
          batchOutputPerMillionUsd: 1.0,
          pricingSourceUrl: "https://anthropic.com",
          verifiedAt: "2026-12-23",
        },
      },
    ];

    const noNegative = optimizeWorkloadCost(
      makeWorkload({
        currentProvider: "openai",
        currentModelId: "cheap-base",
        qualityRequirement: "cost-efficient",
      }),
      {
        enableModelDowngrade: true,
        enablePromptCaching: true,
        enableBatchProcessing: true,
        enableCommittedCapacity: false,
      },
      expensiveCatalog,
    );

    expect(noNegative.topAlternatives).toHaveLength(0);
    expect(noNegative.monthlySavingsUsd).toBe(0);
    expect(noNegative.optimizedMonthlySpendUsd).toBe(
      noNegative.currentMonthlySpendUsd,
    );
  });

  it("13. labels DeepSeek calculations as peak-rate estimation by default and supports off-peak schedule + distinct Together 1214 rates", () => {
    const deepseekWorkload = makeWorkload({
      currentProvider: "deepseek",
      currentModelId: "deepseek-flash",
      monthlyRequests: 10_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 1_000,
      repeatedPrefixSharePercent: 50,
      batchEligibleSharePercent: 0,
    });

    // Peak: 5M uncached * $0.30 + 5M cache hit * $0.006 + 10M out * $1.20
    // Baseline: 10M * $0.30 ($3.00) + 10M * $1.20 ($12.00) = $15.00
    // Caching saves 5M * ($0.30 - $0.006) = $1.47 => optimized $13.53
    const peakAnalysis = optimizeWorkloadCost(deepseekWorkload, {
      enableModelDowngrade: false,
      enablePromptCaching: true,
      enableBatchProcessing: false,
      enableCommittedCapacity: false,
    });

    expect(peakAnalysis.baseline.activeRateBasisLabel).toBe(
      "Peak-rate estimation",
    );
    expect(peakAnalysis.currentMonthlySpendUsd).toBe(15);
    expect(peakAnalysis.perLeverSavings?.promptCachingUsd).toBe(1.47);
    expect(peakAnalysis.optimizedMonthlySpendUsd).toBe(13.53);
    expect(
      peakAnalysis.pricingAssumptions.some(
        (n) =>
          n.category === "time_of_day" &&
          /peak-rate estimation/i.test(n.title),
      ),
    ).toBe(true);

    // Explicit off-peak window (50% lower): $0.15 miss / $0.003 hit / $0.60 out
    const offPeakAnalysis = optimizeWorkloadCost(deepseekWorkload, {
      enableModelDowngrade: false,
      enablePromptCaching: true,
      enableBatchProcessing: false,
      enableCommittedCapacity: false,
      deepseekPricingWindow: "off_peak",
    });

    expect(offPeakAnalysis.currentMonthlySpendUsd).toBe(7.5);
    expect(offPeakAnalysis.perLeverSavings?.promptCachingUsd).toBe(0.735);
    expect(offPeakAnalysis.optimizedMonthlySpendUsd).toBe(6.765);

    // Distinct Together AI DeepSeek-V4.1-Flash ($0.30/$1.20) vs DeepSeek-V4.1-Flash-1214 ($0.24/$0.96)
    const base1017 = optimizeWorkloadCost(
      makeWorkload({
        currentProvider: "together_ai",
        currentModelId: "deepseek-ai/DeepSeek-V4.1-Flash",
        monthlyRequests: 10_000,
        avgInputTokens: 1_000,
        avgOutputTokens: 1_000,
      }),
      {
        enableModelDowngrade: false,
        enablePromptCaching: false,
        enableBatchProcessing: false,
        enableCommittedCapacity: false,
      },
    );
    const fp4Variant1214 = optimizeWorkloadCost(
      makeWorkload({
        currentProvider: "together_ai",
        currentModelId: "deepseek-ai/DeepSeek-V4.1-Flash-1214",
        monthlyRequests: 10_000,
        avgInputTokens: 1_000,
        avgOutputTokens: 1_000,
      }),
      {
        enableModelDowngrade: false,
        enablePromptCaching: false,
        enableBatchProcessing: false,
        enableCommittedCapacity: false,
      },
    );

    expect(base1017.currentMonthlySpendUsd).toBe(15);
    expect(fp4Variant1214.currentMonthlySpendUsd).toBe(12);
  });

  it("14. withholds Anthropic read-only cache savings without cache-write data, accounts for 5m/1h write multipliers when supplied, and enforces Gemini/long-context brackets", () => {
    const opusWorkload = makeWorkload({
      currentProvider: "anthropic",
      currentModelId: "claude-opus-5-6",
      monthlyRequests: 10_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 0,
      repeatedPrefixSharePercent: 50,
    });

    // Baseline: 10M * $4.00 = $40.00. Without cacheWritePolicy, read-only caching savings are withheld.
    const withheld = optimizeWorkloadCost(opusWorkload, {
      enableModelDowngrade: false,
      enablePromptCaching: true,
      enableBatchProcessing: false,
      enableCommittedCapacity: false,
    });

    expect(withheld.currentMonthlySpendUsd).toBe(40);
    expect(withheld.perLeverSavings?.promptCachingUsd).toBe(0);
    expect(withheld.unavailableReasons.join(" ")).toMatch(/cache-write/i);

    // With 5m TTL (1.25x = $5.00/1M) on 10% of 5M repeated tokens (0.5M write + 4.5M read @ $0.20):
    // Uncached 5M cost = $20.00; Cache cost = (0.5M * $5.00) + (4.5M * $0.20) = $2.50 + $0.90 = $3.40 => net savings $16.60
    const accounted5m = optimizeWorkloadCost(opusWorkload, {
      enableModelDowngrade: false,
      enablePromptCaching: true,
      enableBatchProcessing: false,
      enableCommittedCapacity: false,
      cacheWritePolicy: {
        ttl: "5m",
        writeShareOfRepeatedPrefixPercent: 10,
      },
    });
    expect(accounted5m.perLeverSavings?.promptCachingUsd).toBe(16.6);
    expect(accounted5m.optimizedMonthlySpendUsd).toBe(23.4);

    // When 100% of repeated prefix is cache writes (1h TTL 2.0x), write surcharge exceeds read savings => skipped
    const negativeNet = optimizeWorkloadCost(opusWorkload, {
      enableModelDowngrade: false,
      enablePromptCaching: true,
      enableBatchProcessing: false,
      enableCommittedCapacity: false,
      cacheWritePolicy: {
        ttl: "1h",
        writeShareOfRepeatedPrefixPercent: 100,
      },
    });
    expect(negativeNet.perLeverSavings?.promptCachingUsd).toBe(0);
    expect(negativeNet.optimizedMonthlySpendUsd).toBe(40);

    // Gemini 3.8 Flash uses today's active introductory rate ($0.75/$3.75) on 2026-12-23,
    // never future Jan 1, 2027 pricing ($1.50/$7.50)
    const geminiWorkload = makeWorkload({
      currentProvider: "google_gemini",
      currentModelId: "gemini-3.8-flash",
      monthlyRequests: 10_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 1_000,
    });
    const geminiToday = optimizeWorkloadCost(geminiWorkload, {
      enableModelDowngrade: false,
      enablePromptCaching: false,
      enableBatchProcessing: false,
      enableCommittedCapacity: false,
      evaluationDate: "2026-12-23",
    });
    const geminiFuture = optimizeWorkloadCost(geminiWorkload, {
      enableModelDowngrade: false,
      enablePromptCaching: false,
      enableBatchProcessing: false,
      enableCommittedCapacity: false,
      evaluationDate: "2027-01-01",
    });

    // Today: 10M*$0.75 + 10M*$3.75 = $45.00; Future: 10M*$1.50 + 10M*$7.50 = $90.00
    expect(geminiToday.currentMonthlySpendUsd).toBe(45);
    expect(geminiToday.baseline.activeRateBasisLabel).toMatch(/Introductory/i);
    expect(geminiFuture.currentMonthlySpendUsd).toBe(90);

    // Long-context brackets: Haiku >100K (5x rate), GPT-5.4 >272K (2x rate), GPT-6 Luna >272K (batch withheld)
    const haikuLong = optimizeWorkloadCost(
      makeWorkload({
        currentProvider: "anthropic",
        currentModelId: "claude-haiku-5-5",
        monthlyRequests: 10,
        avgInputTokens: 150_000,
        avgOutputTokens: 10_000,
      }),
      {
        enableModelDowngrade: false,
        enablePromptCaching: false,
        enableBatchProcessing: false,
        enableCommittedCapacity: false,
      },
    );
    // 1.5M * $0.50 ($0.75) + 0.1M * $2.50 ($0.25) = $1.00
    expect(haikuLong.currentMonthlySpendUsd).toBe(1);
    expect(haikuLong.baseline.activeRateBasisLabel).toMatch(/Long-context/i);

    const lunaLongBatch = optimizeWorkloadCost(
      makeWorkload({
        currentProvider: "openai",
        currentModelId: "gpt-6-luna",
        monthlyRequests: 10,
        avgInputTokens: 300_000,
        avgOutputTokens: 10_000,
        batchEligibleSharePercent: 50,
      }),
      {
        enableModelDowngrade: false,
        enablePromptCaching: false,
        enableBatchProcessing: true,
        enableCommittedCapacity: false,
      },
    );
    // 3M * $0.20 ($0.60) + 0.1M * $0.75 ($0.075) = $0.675; batch withheld above 272K
    expect(lunaLongBatch.currentMonthlySpendUsd).toBe(0.675);
    expect(lunaLongBatch.perLeverSavings?.batchProcessingUsd).toBe(0);
    expect(lunaLongBatch.unavailableReasons.join(" ")).toMatch(/Batch API/i);

    // Context window filter excludes <500K models (e.g. gpt-5.4-mini 400K, mistral-small 262K, Qwen3.5-9B 262K)
    const ultraLong = optimizeWorkloadCost({
      currentProvider: "openai",
      currentModelId: "gpt-5.4",
      monthlyRequests: 100,
      avgInputTokens: 500_000,
      avgOutputTokens: 10_000,
      taskType: "summarization",
      qualityRequirement: "cost-efficient",
      repeatedPrefixSharePercent: 0,
      batchEligibleSharePercent: 0,
    });
    expect(
      ultraLong.topAlternatives.some((alt) =>
        [
          "gpt-5.4-mini",
          "mistral-small-latest",
          "ministral-8b-latest",
          "Qwen/Qwen3.5-9B",
        ].includes(alt.modelId),
      ),
    ).toBe(false);
  });
});

describe("format utilities", () => {
  it("formats USD amounts and compact counts deterministically", () => {
    expect(formatCurrencyUsd(1234.5)).toBe("$1,234.50");
    expect(formatCompactNumber(5_000_000)).toBe("5M");
  });
});
