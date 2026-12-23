import type {
  BaselineCostSummary,
  CacheWritePolicyOption,
  CommittedCapacityAssumption,
  CostEstimateLineItem,
  CostEstimationResult,
  CostOptimizationAnalysis,
  CostOptimizationOptions,
  DeepSeekPricingWindow,
  ModelCatalogEntry,
  ModelOptimizationOption,
  ModelPricingEntry,
  ModelTier,
  PerLeverSavingsBreakdown,
  PricingAssumptionNotice,
  TokenAllocationBreakdown,
  WorkloadInput,
} from "@/types";
import {
  getAllCatalogModels,
  getProviderById,
  getRecommendedModelsWithVerifiedPricing,
} from "@/lib/models/pricing-registry";

export const DEFAULT_COMMITTED_CAPACITY_DISCOUNT_RATE = 0.2;
export const DEFAULT_PRICING_EVALUATION_DATE = "2026-12-23";
const DEFAULT_MAX_ALTERNATIVES = 3;
const TOKENS_PER_MILLION = 1_000_000n;
const PRICE_MICRO_SCALE = 1_000_000n;
const PICO_TO_MICRO_ROUND = 500_000n;
const PICO_PER_MICRO = 1_000_000n;
const BPS_SCALE = 10_000n;

export interface MonthlyTokenVolume {
  monthlyInputTokens: number;
  monthlyOutputTokens: number;
  monthlyTotalTokens: number;
  repeatedPrefixInputTokens: number;
  uncachedInputTokens: number;
  batchEligibleRequests: number;
  realtimeRequests: number;
}

/**
 * Scales an integer token or request count by a percentage [0, 100] using BigInt
 * arithmetic so large workloads do not overflow IEEE-754 integer precision.
 */
function scaleCountByPercent(total: number, percent: number): number {
  if (total <= 0 || percent <= 0) {
    return 0;
  }
  if (percent >= 100) {
    return total;
  }
  const basisPoints = BigInt(Math.round(percent * 100));
  return Number((BigInt(total) * basisPoints + 5_000n) / BPS_SCALE);
}

/**
 * Converts a USD price per 1M tokens to microdollars per 1M tokens (integer BigInt),
 * yielding picodollars (1e-12 USD) when multiplied directly by raw token counts.
 */
function pricePerMillionToScaled(pricePerMillionUsd: number): bigint {
  return BigInt(Math.round(pricePerMillionUsd * 1_000_000));
}

/**
 * Computes exact token cost in picodollars (1e-12 USD):
 * costUsd = (tokens / 1,000,000) * pricePerMillionUsd
 *         = (tokens * (pricePerMillionUsd * 1e6)) / 1e12.
 */
function computeTokenCostPico(tokens: number, pricePerMillionUsd: number): bigint {
  if (tokens <= 0 || pricePerMillionUsd <= 0) {
    return 0n;
  }
  return BigInt(tokens) * pricePerMillionToScaled(pricePerMillionUsd);
}

/**
 * Converts picodollars (1e-12 USD) to USD rounded cleanly to 6 decimal places.
 */
function picoToUsd(picoDollars: bigint): number {
  if (picoDollars === 0n) {
    return 0;
  }
  const sign = picoDollars < 0n ? -1 : 1;
  const absPico = picoDollars < 0n ? -picoDollars : picoDollars;
  const microDollars = (absPico + PICO_TO_MICRO_ROUND) / PICO_PER_MICRO;
  return (sign * Number(microDollars)) / Number(PRICE_MICRO_SCALE);
}

function roundPercent(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Computes monthly token and request volumes deterministically from validated workload parameters.
 */
export function calculateMonthlyTokenVolume(
  workload: Pick<
    WorkloadInput,
    | "monthlyRequests"
    | "avgInputTokens"
    | "avgOutputTokens"
    | "repeatedPrefixSharePercent"
    | "batchEligibleSharePercent"
  >,
): MonthlyTokenVolume {
  const monthlyInputTokens = workload.monthlyRequests * workload.avgInputTokens;
  const monthlyOutputTokens =
    workload.monthlyRequests * workload.avgOutputTokens;
  const monthlyTotalTokens = monthlyInputTokens + monthlyOutputTokens;

  const repeatedPrefixInputTokens = scaleCountByPercent(
    monthlyInputTokens,
    workload.repeatedPrefixSharePercent,
  );
  const uncachedInputTokens = monthlyInputTokens - repeatedPrefixInputTokens;

  const batchEligibleRequests = scaleCountByPercent(
    workload.monthlyRequests,
    workload.batchEligibleSharePercent,
  );
  const realtimeRequests = workload.monthlyRequests - batchEligibleRequests;

  return {
    monthlyInputTokens,
    monthlyOutputTokens,
    monthlyTotalTokens,
    repeatedPrefixInputTokens,
    uncachedInputTokens,
    batchEligibleRequests,
    realtimeRequests,
  };
}

/**
 * Determines which normalized model tiers are eligible downgrade candidates
 * for a given workload's quality requirement and task type.
 */
export function getEligibleTargetTiers(
  workload: Pick<WorkloadInput, "qualityRequirement" | "taskType">,
): readonly ModelTier[] {
  switch (workload.qualityRequirement) {
    case "high":
      return ["flagship"];
    case "balanced":
      return ["flagship", "mid-tier"];
    case "cost-efficient":
      return ["flagship", "mid-tier", "small-efficient"];
  }
}

interface ResolvedOptions {
  enableModelDowngrade: boolean;
  enablePromptCaching: boolean;
  enableBatchProcessing: boolean;
  enableCommittedCapacity: boolean;
  committedCapacityDiscountRate: number;
  maxAlternatives: number;
  deepseekPricingWindow: DeepSeekPricingWindow;
  cacheWritePolicy: CacheWritePolicyOption | null;
  evaluationDate: string;
}

function resolveOptions(options?: CostOptimizationOptions): ResolvedOptions {
  const rawRate =
    options?.committedCapacityDiscountRate ??
    DEFAULT_COMMITTED_CAPACITY_DISCOUNT_RATE;
  const clampedRate = Math.min(1, Math.max(0, rawRate));

  return {
    enableModelDowngrade: options?.enableModelDowngrade ?? true,
    enablePromptCaching: options?.enablePromptCaching ?? true,
    enableBatchProcessing: options?.enableBatchProcessing ?? true,
    enableCommittedCapacity: options?.enableCommittedCapacity ?? true,
    committedCapacityDiscountRate: clampedRate,
    maxAlternatives: Math.max(
      0,
      options?.maxAlternatives ?? DEFAULT_MAX_ALTERNATIVES,
    ),
    deepseekPricingWindow: options?.deepseekPricingWindow ?? "peak",
    cacheWritePolicy: options?.cacheWritePolicy ?? null,
    evaluationDate: options?.evaluationDate ?? DEFAULT_PRICING_EVALUATION_DATE,
  };
}

interface EffectiveModelRates {
  inputPerMillionUsd: number;
  outputPerMillionUsd: number;
  cachedInputPerMillionUsd: number | null;
  cacheWrite5mPerMillionUsd: number | null;
  cacheWrite1hPerMillionUsd: number | null;
  cacheStoragePerMillionPerHourUsd: number | null;
  batchSupported: boolean;
  batchInputPerMillionUsd: number | null;
  batchOutputPerMillionUsd: number | null;
  activeRateBasisLabel: string;
  assumptions: PricingAssumptionNotice[];
}

function resolveEffectiveModelRates(
  model: ModelPricingEntry,
  workload: Pick<WorkloadInput, "avgInputTokens" | "repeatedPrefixSharePercent">,
  options: ResolvedOptions,
): EffectiveModelRates {
  const pricing = model.pricing;
  let inputPerMillionUsd = pricing.inputPerMillionUsd;
  let outputPerMillionUsd = pricing.outputPerMillionUsd;
  let cachedInputPerMillionUsd = pricing.cachedInputPerMillionUsd;
  let cacheWrite5mPerMillionUsd = pricing.cacheWrite5mPerMillionUsd ?? null;
  let cacheWrite1hPerMillionUsd = pricing.cacheWrite1hPerMillionUsd ?? null;
  let cacheStoragePerMillionPerHourUsd =
    pricing.cacheStoragePerMillionPerHourUsd ?? null;
  let batchSupported = pricing.batchSupported;
  let batchInputPerMillionUsd = pricing.batchInputPerMillionUsd;
  let batchOutputPerMillionUsd = pricing.batchOutputPerMillionUsd;

  const rateLabels: string[] = [];
  const assumptions: PricingAssumptionNotice[] = [];

  // 1. Date-aware introductory pricing resolution (never treat future pricing as today's active price)
  if (pricing.introductoryPricing) {
    const intro = pricing.introductoryPricing;
    if (options.evaluationDate >= intro.standardRateEffectiveDate) {
      inputPerMillionUsd = intro.standardInputPerMillionUsd;
      outputPerMillionUsd = intro.standardOutputPerMillionUsd;
      cachedInputPerMillionUsd = intro.standardCachedInputPerMillionUsd;
      batchInputPerMillionUsd = intro.standardBatchInputPerMillionUsd ?? null;
      batchOutputPerMillionUsd = intro.standardBatchOutputPerMillionUsd ?? null;
      cacheStoragePerMillionPerHourUsd =
        intro.standardCacheStoragePerMillionPerHourUsd ??
        cacheStoragePerMillionPerHourUsd;
      rateLabels.push(
        `Standard rates (post-${intro.expiresOn})`,
      );
      assumptions.push({
        category: "introductory_rate",
        title: `${model.displayName} standard post-introductory pricing`,
        detail: `Using scheduled standard pricing effective ${intro.standardRateEffectiveDate} ($${inputPerMillionUsd}/1M in, $${outputPerMillionUsd}/1M out).`,
      });
    } else {
      rateLabels.push(`Introductory pricing (through ${intro.expiresOn})`);
      assumptions.push({
        category: "introductory_rate",
        title: `${model.displayName} introductory rates expire ${intro.expiresOn}`,
        detail: intro.note,
      });
    }
  }

  // 2. Time-of-day pricing schedule (DeepSeek Peak vs Off-Peak)
  if (pricing.timeOfDayPricing) {
    const schedule = pricing.timeOfDayPricing;
    if (options.deepseekPricingWindow === "off_peak") {
      inputPerMillionUsd = schedule.offPeakInputPerMillionUsd;
      outputPerMillionUsd = schedule.offPeakOutputPerMillionUsd;
      cachedInputPerMillionUsd = schedule.offPeakCachedInputPerMillionUsd;
      rateLabels.push(
        `Off-peak schedule (${schedule.offPeakDiscountPercent}% lower than peak)`,
      );
      assumptions.push({
        category: "time_of_day",
        title: `${model.displayName} off-peak time window applied`,
        detail: `Using DeepSeek off-peak rates ($${inputPerMillionUsd} cache-miss / $${cachedInputPerMillionUsd} cache-hit / $${outputPerMillionUsd} output per 1M). Peak UTC windows (${schedule.peakWindowsUtc}) bill at 2x these rates.`,
      });
    } else {
      rateLabels.push("Peak-rate estimation");
      assumptions.push({
        category: "time_of_day",
        title: `${model.displayName} modeled as peak-rate estimation`,
        detail: `Uses conservative DeepSeek peak rates (${schedule.peakWindowsUtc}): $${inputPerMillionUsd}/1M cache-miss input, $${cachedInputPerMillionUsd}/1M cache-hit input, $${outputPerMillionUsd}/1M output. Off-peak hours & weekends receive ${schedule.offPeakDiscountPercent}% lower rates ($${schedule.offPeakInputPerMillionUsd}/$${schedule.offPeakCachedInputPerMillionUsd}/$${schedule.offPeakOutputPerMillionUsd}).`,
      });
    }
  }

  // 3. Prompt-length bracket check (e.g., >100K Anthropic Haiku, >200K Gemini 3.1 Pro, >272K OpenAI)
  if (pricing.longContextBracket) {
    const bracket = pricing.longContextBracket;
    if (workload.avgInputTokens > bracket.thresholdInputTokens) {
      inputPerMillionUsd = bracket.inputPerMillionUsd;
      outputPerMillionUsd = bracket.outputPerMillionUsd;
      cachedInputPerMillionUsd = bracket.cachedInputPerMillionUsd;
      if (bracket.cacheWrite5mPerMillionUsd !== undefined) {
        cacheWrite5mPerMillionUsd = bracket.cacheWrite5mPerMillionUsd;
      }
      if (bracket.cacheWrite1hPerMillionUsd !== undefined) {
        cacheWrite1hPerMillionUsd = bracket.cacheWrite1hPerMillionUsd;
      }
      if (
        bracket.batchInputPerMillionUsd === null ||
        bracket.batchOutputPerMillionUsd === null
      ) {
        batchSupported = false;
        batchInputPerMillionUsd = null;
        batchOutputPerMillionUsd = null;
      } else if (
        bracket.batchInputPerMillionUsd !== undefined &&
        bracket.batchOutputPerMillionUsd !== undefined
      ) {
        batchInputPerMillionUsd = bracket.batchInputPerMillionUsd;
        batchOutputPerMillionUsd = bracket.batchOutputPerMillionUsd;
      }
      rateLabels.push(
        `Long-context tier (>${bracket.thresholdInputTokens.toLocaleString("en-US")} tokens)`,
      );
      assumptions.push({
        category: "prompt_length",
        title: `${model.displayName} long-context bracket active`,
        detail: bracket.note,
      });
    } else {
      assumptions.push({
        category: "prompt_length",
        title: `${model.displayName} uses <=${bracket.thresholdInputTokens.toLocaleString("en-US")}-token prompt bracket`,
        detail: `Calculated using standard <=${bracket.thresholdInputTokens.toLocaleString("en-US")}-token rates based on average input length (${workload.avgInputTokens.toLocaleString("en-US")} tokens). ${bracket.note}`,
      });
    }
  }

  // 4. Context window warning when average input alone exceeds verified model window
  if (
    model.contextWindowTokens !== null &&
    workload.avgInputTokens > model.contextWindowTokens
  ) {
    assumptions.push({
      category: "prompt_length",
      title: `${model.displayName} context window exceeded`,
      detail: `Average input (${workload.avgInputTokens.toLocaleString("en-US")} tokens) exceeds ${model.displayName}'s ${model.contextWindowTokens.toLocaleString("en-US")}-token context window.`,
    });
  }

  // 5. Cache storage limitation (Gemini hourly cache storage fee is not modeled in token shares)
  if (
    cacheStoragePerMillionPerHourUsd !== null &&
    workload.repeatedPrefixSharePercent > 0
  ) {
    assumptions.push({
      category: "cache_write",
      title: `${model.displayName} context cache storage fee excluded`,
      detail: `Cache storage ($${cacheStoragePerMillionPerHourUsd}/1M tokens/hour) depends on TTL duration and is not deducted from token-level caching savings.`,
    });
  }

  // 6. Regional / endpoint multiplier note
  if (pricing.regionalSurchargeNote) {
    assumptions.push({
      category: "regional",
      title: `${model.displayName} global endpoint pricing used`,
      detail: pricing.regionalSurchargeNote,
    });
  }

  return {
    inputPerMillionUsd,
    outputPerMillionUsd,
    cachedInputPerMillionUsd,
    cacheWrite5mPerMillionUsd,
    cacheWrite1hPerMillionUsd,
    cacheStoragePerMillionPerHourUsd,
    batchSupported,
    batchInputPerMillionUsd,
    batchOutputPerMillionUsd,
    activeRateBasisLabel:
      rateLabels.length > 0 ? rateLabels.join(" · ") : "Standard verified rate",
    assumptions,
  };
}

/**
 * Calculates baseline monthly spend on a specific verified model without optimization levers.
 */
export function calculateBaselineSpendForModel(
  workload: WorkloadInput,
  model: ModelPricingEntry,
  options?: Pick<CostOptimizationOptions, "deepseekPricingWindow" | "evaluationDate">,
): {
  monthlyInputTokens: number;
  monthlyOutputTokens: number;
  monthlyInputCostUsd: number;
  monthlyOutputCostUsd: number;
  monthlyTotalCostUsd: number;
} {
  const resolved = resolveOptions(options);
  const effectiveRates = resolveEffectiveModelRates(model, workload, resolved);
  const volume = calculateMonthlyTokenVolume(workload);
  const inputPico = computeTokenCostPico(
    volume.monthlyInputTokens,
    effectiveRates.inputPerMillionUsd,
  );
  const outputPico = computeTokenCostPico(
    volume.monthlyOutputTokens,
    effectiveRates.outputPerMillionUsd,
  );

  const monthlyInputCostUsd = picoToUsd(inputPico);
  const monthlyOutputCostUsd = picoToUsd(outputPico);

  return {
    monthlyInputTokens: volume.monthlyInputTokens,
    monthlyOutputTokens: volume.monthlyOutputTokens,
    monthlyInputCostUsd,
    monthlyOutputCostUsd,
    monthlyTotalCostUsd: picoToUsd(inputPico + outputPico),
  };
}

/**
 * Evaluates a verified target model using the 5-step double-counting-safe pipeline:
 *
 * 1. Compute baseline input + output cost on the current model and standard cost on the candidate model.
 *    If candidate is a downgrade, modelDowngradeUsd = max(0, baselineCost - candidateStandardCost).
 * 2. Apply prompt caching ONLY to the repeated-prefix share of input tokens (when cached pricing exists).
 *    Claimed tokens: `cachedInputTokens`.
 * 3. Apply batch pricing ONLY to the batch-eligible share of remaining *uncached* input tokens and
 *    output tokens (when official batch pricing exists). This guarantees no input token receives both
 *    a caching discount and a batch discount.
 * 4. Apply the assumed 20% committed-capacity discount ONLY to the remaining standard-rate real-time
 *    spend (`realtimeUncachedInputTokens` + `realtimeOutputTokens`), never stacking on cached or batch spend.
 * 5. Sum final optimized cost and compute net savings vs baseline, clamping savings at >= 0.
 */
function evaluateModelWithLevers(
  workload: WorkloadInput,
  baselineTotalPico: bigint,
  candidate: ModelPricingEntry,
  isCurrentModel: boolean,
  options: ResolvedOptions,
): ModelOptimizationOption & {
  standardCostPico: bigint;
  optimizedCostPico: bigint;
} {
  const pricing = candidate.pricing;
  const effective = resolveEffectiveModelRates(candidate, workload, options);
  const providerMeta = getProviderById(candidate.provider);
  const volume = calculateMonthlyTokenVolume(workload);
  const unavailableLeverReasons: string[] = [];
  const pricingAssumptions: PricingAssumptionNotice[] = [...effective.assumptions];

  // Step 1: Standard (unoptimized) cost on candidate model
  const stdInputPico = computeTokenCostPico(
    volume.monthlyInputTokens,
    effective.inputPerMillionUsd,
  );
  const stdOutputPico = computeTokenCostPico(
    volume.monthlyOutputTokens,
    effective.outputPerMillionUsd,
  );
  const standardCostPico = stdInputPico + stdOutputPico;

  // Step 2: Prompt caching on eligible repeated-prefix input tokens only,
  // explicitly accounting for cache-write surcharges when applicable.
  let cachedInputTokens = 0;
  let cachingSavingsPico = 0n;
  let cachedInputCostPico = 0n;

  if (options.enablePromptCaching && workload.repeatedPrefixSharePercent > 0) {
    const hasCacheWriteSurcharge =
      effective.cacheWrite5mPerMillionUsd !== null &&
      effective.cacheWrite5mPerMillionUsd > effective.inputPerMillionUsd;

    if (effective.cachedInputPerMillionUsd === null) {
      unavailableLeverReasons.push(
        `${candidate.displayName} does not list verified cached-input pricing; prompt caching savings unavailable.`,
      );
    } else if (
      effective.cachedInputPerMillionUsd >= effective.inputPerMillionUsd
    ) {
      unavailableLeverReasons.push(
        `${candidate.displayName} cached input rate is not lower than its standard input rate.`,
      );
    } else if (hasCacheWriteSurcharge && options.cacheWritePolicy === null) {
      const write5m = effective.cacheWrite5mPerMillionUsd;
      const write1h = effective.cacheWrite1hPerMillionUsd;
      const reason = `${candidate.displayName} incurs cache-write surcharges ($${write5m}/1M for 5m TTL [1.25x]${write1h !== null ? `, $${write1h}/1M for 1h TTL [2.0x]` : ""}) versus $${effective.cachedInputPerMillionUsd}/1M cache reads; read-only cache savings are withheld unless cache-write frequency and TTL are supplied.`;
      unavailableLeverReasons.push(reason);
      pricingAssumptions.push({
        category: "cache_write",
        title: `${candidate.displayName} cache-write cost required for caching savings`,
        detail: reason,
      });
    } else if (hasCacheWriteSurcharge && options.cacheWritePolicy !== null) {
      const policy = options.cacheWritePolicy;
      const writeRate =
        policy.ttl === "1h"
          ? (effective.cacheWrite1hPerMillionUsd ??
            effective.cacheWrite5mPerMillionUsd!)
          : effective.cacheWrite5mPerMillionUsd!;
      const clampedWriteShare = Math.min(
        100,
        Math.max(0, policy.writeShareOfRepeatedPrefixPercent),
      );
      const writeTokens = scaleCountByPercent(
        volume.repeatedPrefixInputTokens,
        clampedWriteShare,
      );
      const readTokens = volume.repeatedPrefixInputTokens - writeTokens;
      const uncachedEquivalentPico = computeTokenCostPico(
        volume.repeatedPrefixInputTokens,
        effective.inputPerMillionUsd,
      );
      const combinedCacheCostPico =
        computeTokenCostPico(writeTokens, writeRate) +
        computeTokenCostPico(readTokens, effective.cachedInputPerMillionUsd);
      const rawNetSavingsPico = uncachedEquivalentPico - combinedCacheCostPico;

      if (rawNetSavingsPico > 0n) {
        cachedInputTokens = volume.repeatedPrefixInputTokens;
        cachedInputCostPico = combinedCacheCostPico;
        cachingSavingsPico = rawNetSavingsPico;
        pricingAssumptions.push({
          category: "cache_write",
          title: `${candidate.displayName} net caching accounts for ${policy.ttl} writes`,
          detail: `Billed ${clampedWriteShare}% of repeated-prefix tokens at $${writeRate}/1M (${policy.ttl} cache write) and ${(100 - clampedWriteShare).toFixed(0)}% at $${effective.cachedInputPerMillionUsd}/1M (cache read).`,
        });
      } else {
        const negativeReason = `${candidate.displayName} cache-write cost (${clampedWriteShare}% writes at $${writeRate}/1M for ${policy.ttl} TTL) exceeds cache-read savings ($${effective.cachedInputPerMillionUsd}/1M); caching is skipped rather than inflating spend.`;
        unavailableLeverReasons.push(negativeReason);
        pricingAssumptions.push({
          category: "cache_write",
          title: `${candidate.displayName} caching skipped (writes exceed read savings)`,
          detail: negativeReason,
        });
      }
    } else {
      cachedInputTokens = volume.repeatedPrefixInputTokens;
      const uncachedEquivalentPico = computeTokenCostPico(
        cachedInputTokens,
        effective.inputPerMillionUsd,
      );
      cachedInputCostPico = computeTokenCostPico(
        cachedInputTokens,
        effective.cachedInputPerMillionUsd,
      );
      cachingSavingsPico = uncachedEquivalentPico - cachedInputCostPico;
    }
  }

  // Remaining uncached input tokens never overlap with cachedInputTokens
  const remainingUncachedInputTokens =
    volume.monthlyInputTokens - cachedInputTokens;

  // Step 3: Batch processing on eligible share of remaining uncached input & output tokens
  let batchUncachedInputTokens = 0;
  let batchOutputTokens = 0;
  let batchSavingsPico = 0n;
  let batchCostPico = 0n;

  if (options.enableBatchProcessing && workload.batchEligibleSharePercent > 0) {
    if (
      !effective.batchSupported ||
      effective.batchInputPerMillionUsd === null ||
      effective.batchOutputPerMillionUsd === null
    ) {
      unavailableLeverReasons.push(
        `${candidate.displayName} does not offer verified Batch API pricing for this bracket; batch savings unavailable.`,
      );
    } else {
      batchUncachedInputTokens = scaleCountByPercent(
        remainingUncachedInputTokens,
        workload.batchEligibleSharePercent,
      );
      batchOutputTokens = scaleCountByPercent(
        volume.monthlyOutputTokens,
        workload.batchEligibleSharePercent,
      );

      const stdBatchSliceInPico = computeTokenCostPico(
        batchUncachedInputTokens,
        effective.inputPerMillionUsd,
      );
      const batchSliceInPico = computeTokenCostPico(
        batchUncachedInputTokens,
        effective.batchInputPerMillionUsd,
      );

      const stdBatchSliceOutPico = computeTokenCostPico(
        batchOutputTokens,
        effective.outputPerMillionUsd,
      );
      const batchSliceOutPico = computeTokenCostPico(
        batchOutputTokens,
        effective.batchOutputPerMillionUsd,
      );

      batchCostPico = batchSliceInPico + batchSliceOutPico;
      const rawBatchSavings =
        stdBatchSliceInPico -
        batchSliceInPico +
        (stdBatchSliceOutPico - batchSliceOutPico);
      batchSavingsPico = rawBatchSavings > 0n ? rawBatchSavings : 0n;
    }
  }

  // Step 4: Committed capacity (20% assignment assumption) ONLY on remaining undiscounted spend
  const realtimeUncachedInputTokens =
    remainingUncachedInputTokens - batchUncachedInputTokens;
  const realtimeOutputTokens = volume.monthlyOutputTokens - batchOutputTokens;

  const eligibleRemainingSpendPico =
    computeTokenCostPico(
      realtimeUncachedInputTokens,
      effective.inputPerMillionUsd,
    ) +
    computeTokenCostPico(
      realtimeOutputTokens,
      effective.outputPerMillionUsd,
    );

  let committedSavingsPico = 0n;
  const committedApplied =
    options.enableCommittedCapacity &&
    options.committedCapacityDiscountRate > 0 &&
    eligibleRemainingSpendPico > 0n;

  if (committedApplied) {
    const discountBps = BigInt(
      Math.round(options.committedCapacityDiscountRate * 10_000),
    );
    committedSavingsPico =
      (eligibleRemainingSpendPico * discountBps + 5_000n) / BPS_SCALE;
  }

  const residualRealtimeCostPico =
    eligibleRemainingSpendPico - committedSavingsPico;

  // Step 5: Total optimized monthly cost & net savings vs baseline
  const optimizedCostPico =
    cachedInputCostPico + batchCostPico + residualRealtimeCostPico;

  const rawNetSavingsPico = baselineTotalPico - optimizedCostPico;
  const netSavingsPico = rawNetSavingsPico > 0n ? rawNetSavingsPico : 0n;

  const rawDowngradePico = isCurrentModel
    ? 0n
    : baselineTotalPico - standardCostPico;
  const modelDowngradePico = rawDowngradePico > 0n ? rawDowngradePico : 0n;

  const optimizedMonthlyCostUsd = picoToUsd(optimizedCostPico);
  const monthlySavingsUsd = picoToUsd(netSavingsPico);
  const annualSavingsUsd = picoToUsd(netSavingsPico * 12n);
  const savingsPercent =
    baselineTotalPico > 0n && netSavingsPico > 0n
      ? roundPercent(
          (Number(netSavingsPico) / Number(baselineTotalPico)) * 100,
        )
      : 0;

  const perLeverSavings: PerLeverSavingsBreakdown = {
    modelDowngradeUsd: picoToUsd(modelDowngradePico),
    promptCachingUsd: picoToUsd(cachingSavingsPico),
    batchProcessingUsd: picoToUsd(batchSavingsPico),
    committedCapacityUsd: picoToUsd(committedSavingsPico),
  };

  const tokenAllocation: TokenAllocationBreakdown = {
    monthlyInputTokens: volume.monthlyInputTokens,
    monthlyOutputTokens: volume.monthlyOutputTokens,
    monthlyTotalTokens: volume.monthlyTotalTokens,
    cachedInputTokens,
    batchUncachedInputTokens,
    realtimeUncachedInputTokens,
    batchOutputTokens,
    realtimeOutputTokens,
    batchEligibleRequests: volume.batchEligibleRequests,
    realtimeRequests: volume.realtimeRequests,
  };

  const discountPercent = Math.round(
    options.committedCapacityDiscountRate * 10000,
  ) / 100;

  const committedCapacityAssumption: CommittedCapacityAssumption = {
    applied: committedApplied,
    discountPercent,
    isOfficialProviderDiscount: false,
    label: `Assumed ${discountPercent}% committed-capacity discount applied only to eligible remaining standard-rate spend (assignment assumption, not an official provider rate).`,
    eligibleRemainingSpendUsd: picoToUsd(eligibleRemainingSpendPico),
  };

  return {
    modelId: candidate.id,
    provider: candidate.provider,
    providerName: providerMeta?.name ?? candidate.provider,
    displayName: candidate.displayName,
    tier: candidate.tier,
    providerTierLabel: candidate.providerTierLabel,
    availabilityStatus: candidate.availabilityStatus,
    isCurrentModel,
    standardMonthlyCostUsd: picoToUsd(standardCostPico),
    optimizedMonthlyCostUsd,
    monthlySavingsUsd,
    annualSavingsUsd,
    savingsPercent,
    perLeverSavings,
    tokenAllocation,
    committedCapacityAssumption,
    activeRateBasisLabel: effective.activeRateBasisLabel,
    pricingAssumptions,
    pricingSourceUrl: pricing.pricingSourceUrl,
    verifiedAt: pricing.verifiedAt,
    pricingNotes: pricing.pricingNotes,
    qualityValidationNote: isCurrentModel
      ? "Current workload model; retains existing quality profile."
      : "Potential cost-saving option based on normalized tier classification; requires quality and latency validation against your workload before switching.",
    unavailableLeverReasons,
    standardCostPico,
    optimizedCostPico,
  };
}

function buildBaselineSummary(
  workload: WorkloadInput,
  currentModel: ModelCatalogEntry | undefined,
  options: ResolvedOptions,
): BaselineCostSummary {
  const volume = calculateMonthlyTokenVolume(workload);
  const providerMeta = getProviderById(workload.currentProvider);

  if (!currentModel || currentModel.provider !== workload.currentProvider) {
    return {
      status: "unavailable",
      modelId: workload.currentModelId,
      provider: workload.currentProvider,
      providerName: providerMeta?.name ?? workload.currentProvider,
      displayName: workload.currentModelId,
      tier: "mid-tier",
      availabilityStatus: "unavailable",
      monthlyInputTokens: volume.monthlyInputTokens,
      monthlyOutputTokens: volume.monthlyOutputTokens,
      monthlyInputCostUsd: null,
      monthlyOutputCostUsd: null,
      currentMonthlySpendUsd: null,
      pricingSourceUrl: providerMeta?.pricingUrl ?? null,
      verifiedAt: null,
      unavailableReason:
        "Selected model was not found for the chosen provider in the verified catalog.",
    };
  }

  if (currentModel.pricing.status === "unavailable") {
    return {
      status: "unavailable",
      modelId: currentModel.id,
      provider: currentModel.provider,
      providerName: providerMeta?.name ?? currentModel.provider,
      displayName: currentModel.displayName,
      tier: currentModel.tier,
      availabilityStatus: currentModel.availabilityStatus,
      lifecycleNote: currentModel.lifecycleNote,
      monthlyInputTokens: volume.monthlyInputTokens,
      monthlyOutputTokens: volume.monthlyOutputTokens,
      monthlyInputCostUsd: null,
      monthlyOutputCostUsd: null,
      currentMonthlySpendUsd: null,
      pricingSourceUrl: currentModel.pricing.pricingSourceUrl,
      verifiedAt: currentModel.pricing.verifiedAt,
      unavailableReason: currentModel.pricing.note,
    };
  }

  const verifiedEntry = currentModel as ModelPricingEntry;
  const effective = resolveEffectiveModelRates(verifiedEntry, workload, options);
  const verifiedBaseline = calculateBaselineSpendForModel(
    workload,
    verifiedEntry,
    options,
  );

  return {
    status: "verified",
    modelId: currentModel.id,
    provider: currentModel.provider,
    providerName: providerMeta?.name ?? currentModel.provider,
    displayName: currentModel.displayName,
    tier: currentModel.tier,
    availabilityStatus: currentModel.availabilityStatus,
    lifecycleNote: currentModel.lifecycleNote,
    activeRateBasisLabel: effective.activeRateBasisLabel,
    monthlyInputTokens: verifiedBaseline.monthlyInputTokens,
    monthlyOutputTokens: verifiedBaseline.monthlyOutputTokens,
    monthlyInputCostUsd: verifiedBaseline.monthlyInputCostUsd,
    monthlyOutputCostUsd: verifiedBaseline.monthlyOutputCostUsd,
    currentMonthlySpendUsd: verifiedBaseline.monthlyTotalCostUsd,
    pricingSourceUrl: currentModel.pricing.pricingSourceUrl,
    verifiedAt: currentModel.pricing.verifiedAt,
    unavailableReason: null,
  };
}

function deduplicateAssumptions(
  notices: readonly PricingAssumptionNotice[],
): PricingAssumptionNotice[] {
  const seen = new Set<string>();
  const unique: PricingAssumptionNotice[] = [];
  for (const notice of notices) {
    const key = `${notice.category}:${notice.title}`;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(notice);
    }
  }
  return unique;
}

/**
 * Deterministic end-to-end LLM workload cost optimizer.
 * Accepts optional catalog injection for isolated unit testing; defaults to the official registry.
 */
export function optimizeWorkloadCost(
  workload: WorkloadInput,
  options?: CostOptimizationOptions,
  catalogOverride?: readonly ModelCatalogEntry[],
): CostOptimizationAnalysis {
  const resolved = resolveOptions(options);
  const catalog = catalogOverride ?? getAllCatalogModels();
  const currentModel = catalog.find(
    (entry) =>
      entry.id === workload.currentModelId &&
      entry.provider === workload.currentProvider,
  );
  const baseline = buildBaselineSummary(workload, currentModel, resolved);
  const unavailableReasons: string[] = [];

  if (
    baseline.availabilityStatus === "deprecated" ||
    baseline.availabilityStatus === "unavailable"
  ) {
    if (baseline.lifecycleNote) {
      unavailableReasons.push(baseline.lifecycleNote);
    }
  }

  if (
    baseline.status === "unavailable" ||
    !currentModel ||
    currentModel.pricing.status !== "verified"
  ) {
    const reason =
      baseline.unavailableReason ??
      "Baseline pricing is unavailable; cost calculations cannot proceed without verified rates.";
    if (!unavailableReasons.includes(reason)) {
      unavailableReasons.push(reason);
    }

    return {
      status: "baseline_unavailable",
      workload,
      baseline,
      currentMonthlySpendUsd: null,
      optimizedMonthlySpendUsd: null,
      monthlySavingsUsd: null,
      annualSavingsUsd: null,
      savingsPercent: null,
      perLeverSavings: null,
      committedCapacityAssumption: null,
      sameModelOptimization: null,
      bestOption: null,
      topAlternatives: [],
      pricingAssumptions: [],
      unavailableReasons,
      summaryMessage:
        "Current model pricing is unavailable in the official registry, so baseline spend and dollar savings are withheld.",
    };
  }

  const verifiedCurrent = currentModel as ModelPricingEntry;
  const effectiveBaselineRates = resolveEffectiveModelRates(
    verifiedCurrent,
    workload,
    resolved,
  );
  const baselineTotalPico =
    computeTokenCostPico(
      baseline.monthlyInputTokens,
      effectiveBaselineRates.inputPerMillionUsd,
    ) +
    computeTokenCostPico(
      baseline.monthlyOutputTokens,
      effectiveBaselineRates.outputPerMillionUsd,
    );

  // Evaluate same-model optimization levers (caching + batch + committed capacity)
  const sameModelInternal = evaluateModelWithLevers(
    workload,
    baselineTotalPico,
    verifiedCurrent,
    true,
    resolved,
  );
  const {
    standardCostPico: _stdSelf,
    optimizedCostPico: _sameOptPico,
    ...sameModelOption
  } = sameModelInternal;

  for (const reason of sameModelOption.unavailableLeverReasons) {
    unavailableReasons.push(reason);
  }

  // Evaluate eligible model downgrade alternatives
  const topAlternatives: ModelOptimizationOption[] = [];

  if (resolved.enableModelDowngrade && resolved.maxAlternatives > 0) {
    const eligibleTiers = new Set(getEligibleTargetTiers(workload));
    const candidatePool = catalogOverride
      ? catalogOverride.filter(
          (entry): entry is ModelPricingEntry =>
            entry.recommendedForNewWorkloads &&
            (entry.availabilityStatus === "active" ||
              entry.availabilityStatus === "preview") &&
            entry.pricing.status === "verified",
        )
      : getRecommendedModelsWithVerifiedPricing();

    const evaluatedCandidates: Array<
      ModelOptimizationOption & {
        standardCostPico: bigint;
        optimizedCostPico: bigint;
      }
    > = [];

    for (const candidate of candidatePool) {
      if (candidate.id === verifiedCurrent.id) {
        continue;
      }
      if (!eligibleTiers.has(candidate.tier)) {
        continue;
      }
      if (
        candidate.contextWindowTokens !== null &&
        workload.avgInputTokens > candidate.contextWindowTokens
      ) {
        continue;
      }

      const evaluated = evaluateModelWithLevers(
        workload,
        baselineTotalPico,
        candidate,
        false,
        resolved,
      );

      // Only recommend alternatives that do not increase standard cost over baseline
      // and yield strictly lower final optimized cost than baseline.
      if (
        evaluated.standardCostPico <= baselineTotalPico &&
        evaluated.optimizedCostPico < baselineTotalPico
      ) {
        evaluatedCandidates.push(evaluated);
      }
    }

    evaluatedCandidates.sort((a, b) => {
      if (a.optimizedCostPico !== b.optimizedCostPico) {
        return a.optimizedCostPico < b.optimizedCostPico ? -1 : 1;
      }
      if (a.standardCostPico !== b.standardCostPico) {
        return a.standardCostPico < b.standardCostPico ? -1 : 1;
      }
      return a.modelId.localeCompare(b.modelId);
    });

    for (const candidate of evaluatedCandidates.slice(
      0,
      resolved.maxAlternatives,
    )) {
      const {
        standardCostPico: _stdAlt,
        optimizedCostPico: _optAlt,
        ...cleanOption
      } = candidate;
      topAlternatives.push(cleanOption);
    }

    if (topAlternatives.length === 0) {
      unavailableReasons.push(
        `No active, verified models in the eligible quality tier (${Array.from(eligibleTiers).join(", ")}) offer a lower standard cost than ${verifiedCurrent.displayName}.`,
      );
    }
  }

  // Pick the best valid option between staying on current model and the top alternative
  const bestAlternative = topAlternatives[0];
  let bestOption: ModelOptimizationOption = sameModelOption;

  if (
    bestAlternative &&
    bestAlternative.optimizedMonthlyCostUsd <
      sameModelOption.optimizedMonthlyCostUsd
  ) {
    bestOption = bestAlternative;
  }

  // Ensure if baseline tokens are zero or no positive savings exist, savings are cleanly 0
  const hasPositiveSavings = bestOption.monthlySavingsUsd > 0;
  const currentMonthlySpendUsd = baseline.currentMonthlySpendUsd ?? 0;

  let summaryMessage: string;
  if (currentMonthlySpendUsd === 0) {
    summaryMessage =
      "Calculated workload spend is $0.00 because token volume is zero.";
  } else if (!hasPositiveSavings) {
    summaryMessage =
      "No verified cost-saving optimizations apply to this configuration; current baseline spend represents the lowest verified cost.";
  } else if (bestOption.isCurrentModel) {
    summaryMessage =
      "Savings are available on your current model through caching, batch processing, and/or committed-capacity assumptions.";
  } else {
    summaryMessage = `Switching to ${bestOption.displayName} with eligible workload optimizations could lower monthly spend, subject to quality validation.`;
  }

  const pricingAssumptions = deduplicateAssumptions([
    ...sameModelOption.pricingAssumptions,
    ...(bestOption.isCurrentModel ? [] : bestOption.pricingAssumptions),
  ]);

  return {
    status: "calculated",
    workload,
    baseline,
    currentMonthlySpendUsd,
    optimizedMonthlySpendUsd: bestOption.optimizedMonthlyCostUsd,
    monthlySavingsUsd: bestOption.monthlySavingsUsd,
    annualSavingsUsd: bestOption.annualSavingsUsd,
    savingsPercent: bestOption.savingsPercent,
    perLeverSavings: bestOption.perLeverSavings,
    committedCapacityAssumption: bestOption.committedCapacityAssumption,
    sameModelOptimization: sameModelOption,
    bestOption,
    topAlternatives,
    pricingAssumptions,
    unavailableReasons,
    summaryMessage,
  };
}

/**
 * Compatibility helper returning baseline cost estimates across provided verified models.
 */
export function buildCostEstimationScaffold(
  workload: WorkloadInput,
  models: readonly ModelPricingEntry[],
): CostEstimationResult {
  const volume = calculateMonthlyTokenVolume(workload);
  const estimates: CostEstimateLineItem[] = models.map((model) => {
    const baseline = calculateBaselineSpendForModel(workload, model);
    return {
      modelId: model.id,
      provider: model.provider,
      displayName: model.displayName,
      tier: model.tier,
      monthlyInputCostUsd: baseline.monthlyInputCostUsd,
      monthlyOutputCostUsd: baseline.monthlyOutputCostUsd,
      monthlyTotalCostUsd: baseline.monthlyTotalCostUsd,
    };
  });

  return {
    workload,
    monthlyInputTokens: volume.monthlyInputTokens,
    monthlyOutputTokens: volume.monthlyOutputTokens,
    estimates,
    generatedAt: new Date().toISOString(),
  };
}

export { TOKENS_PER_MILLION };
