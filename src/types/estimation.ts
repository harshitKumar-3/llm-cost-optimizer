import type {
  ModelAvailabilityStatus,
  ModelTier,
  ProviderId,
} from "./pricing";
import type { WorkloadInput } from "./workload";

export interface CostEstimateLineItem {
  modelId: string;
  provider: ProviderId;
  displayName: string;
  tier: ModelTier;
  monthlyInputCostUsd: number;
  monthlyOutputCostUsd: number;
  monthlyTotalCostUsd: number;
}

export interface CostEstimationResult {
  workload: WorkloadInput;
  monthlyInputTokens: number;
  monthlyOutputTokens: number;
  estimates: CostEstimateLineItem[];
  generatedAt: string;
}

export type DeepSeekPricingWindow = "peak" | "off_peak";

export interface CacheWritePolicyOption {
  ttl: "5m" | "1h";
  writeShareOfRepeatedPrefixPercent: number;
}

export type PricingAssumptionCategory =
  | "time_of_day"
  | "cache_write"
  | "prompt_length"
  | "introductory_rate"
  | "regional"
  | "variant";

export interface PricingAssumptionNotice {
  category: PricingAssumptionCategory;
  title: string;
  detail: string;
}

export interface CostOptimizationOptions {
  enableModelDowngrade?: boolean;
  enablePromptCaching?: boolean;
  enableBatchProcessing?: boolean;
  enableCommittedCapacity?: boolean;
  committedCapacityDiscountRate?: number;
  maxAlternatives?: number;
  deepseekPricingWindow?: DeepSeekPricingWindow;
  cacheWritePolicy?: CacheWritePolicyOption;
  evaluationDate?: string;
}

export interface TokenAllocationBreakdown {
  monthlyInputTokens: number;
  monthlyOutputTokens: number;
  monthlyTotalTokens: number;
  cachedInputTokens: number;
  batchUncachedInputTokens: number;
  realtimeUncachedInputTokens: number;
  batchOutputTokens: number;
  realtimeOutputTokens: number;
  batchEligibleRequests: number;
  realtimeRequests: number;
}

export interface PerLeverSavingsBreakdown {
  modelDowngradeUsd: number;
  promptCachingUsd: number;
  batchProcessingUsd: number;
  committedCapacityUsd: number;
}

export interface CommittedCapacityAssumption {
  applied: boolean;
  discountPercent: number;
  isOfficialProviderDiscount: false;
  label: string;
  eligibleRemainingSpendUsd: number;
}

export interface ModelOptimizationOption {
  modelId: string;
  provider: ProviderId;
  providerName: string;
  displayName: string;
  tier: ModelTier;
  providerTierLabel: string;
  availabilityStatus: ModelAvailabilityStatus;
  isCurrentModel: boolean;
  standardMonthlyCostUsd: number;
  optimizedMonthlyCostUsd: number;
  monthlySavingsUsd: number;
  annualSavingsUsd: number;
  savingsPercent: number;
  perLeverSavings: PerLeverSavingsBreakdown;
  tokenAllocation: TokenAllocationBreakdown;
  committedCapacityAssumption: CommittedCapacityAssumption;
  activeRateBasisLabel: string;
  pricingAssumptions: PricingAssumptionNotice[];
  pricingSourceUrl: string;
  verifiedAt: string;
  pricingNotes?: string;
  qualityValidationNote: string;
  unavailableLeverReasons: string[];
}

export interface BaselineCostSummary {
  status: "verified" | "unavailable";
  modelId: string;
  provider: ProviderId;
  providerName: string;
  displayName: string;
  tier: ModelTier;
  availabilityStatus: ModelAvailabilityStatus;
  lifecycleNote?: string;
  activeRateBasisLabel?: string;
  monthlyInputTokens: number;
  monthlyOutputTokens: number;
  monthlyInputCostUsd: number | null;
  monthlyOutputCostUsd: number | null;
  currentMonthlySpendUsd: number | null;
  pricingSourceUrl: string | null;
  verifiedAt: string | null;
  unavailableReason: string | null;
}

export interface CostOptimizationAnalysis {
  status: "calculated" | "baseline_unavailable";
  workload: WorkloadInput;
  baseline: BaselineCostSummary;
  currentMonthlySpendUsd: number | null;
  optimizedMonthlySpendUsd: number | null;
  monthlySavingsUsd: number | null;
  annualSavingsUsd: number | null;
  savingsPercent: number | null;
  perLeverSavings: PerLeverSavingsBreakdown | null;
  committedCapacityAssumption: CommittedCapacityAssumption | null;
  sameModelOptimization: ModelOptimizationOption | null;
  bestOption: ModelOptimizationOption | null;
  topAlternatives: ModelOptimizationOption[];
  pricingAssumptions: PricingAssumptionNotice[];
  unavailableReasons: string[];
  summaryMessage: string;
}
