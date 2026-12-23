export type ProviderId =
  | "openai"
  | "anthropic"
  | "google_gemini"
  | "mistral"
  | "deepseek"
  | "together_ai";

export type ModelTier = "flagship" | "mid-tier" | "small-efficient";

export type ModelAvailabilityStatus =
  | "active"
  | "preview"
  | "deprecated"
  | "unavailable";

export type PricingStatus = "verified" | "unavailable";

export interface ProviderMetadata {
  id: ProviderId;
  name: string;
  categoryLabel: string;
  shortDescription: string;
  docsUrl: string;
  pricingUrl: string;
}

export interface ModelPricingUnavailable {
  status: "unavailable";
  currency: "USD";
  pricingSourceUrl: string;
  verifiedAt: string;
  note: string;
}

export interface LongContextPricingBracket {
  thresholdInputTokens: number;
  inputPerMillionUsd: number;
  outputPerMillionUsd: number;
  cachedInputPerMillionUsd: number | null;
  cacheWrite5mPerMillionUsd?: number | null;
  cacheWrite1hPerMillionUsd?: number | null;
  batchInputPerMillionUsd?: number | null;
  batchOutputPerMillionUsd?: number | null;
  note: string;
}

export interface TimeOfDayPricingSchedule {
  defaultWindow: "peak";
  peakWindowsUtc: string;
  offPeakDiscountPercent: number;
  offPeakInputPerMillionUsd: number;
  offPeakOutputPerMillionUsd: number;
  offPeakCachedInputPerMillionUsd: number;
  note: string;
}

export interface IntroductoryPricingSchedule {
  expiresOn: string;
  label: string;
  standardRateEffectiveDate: string;
  standardInputPerMillionUsd: number;
  standardOutputPerMillionUsd: number;
  standardCachedInputPerMillionUsd: number | null;
  standardBatchInputPerMillionUsd?: number | null;
  standardBatchOutputPerMillionUsd?: number | null;
  standardCacheStoragePerMillionPerHourUsd?: number | null;
  note: string;
}

export interface ModelPricingVerified {
  status: "verified";
  currency: "USD";
  inputPerMillionUsd: number;
  outputPerMillionUsd: number;
  cachedInputPerMillionUsd: number | null;
  cacheWrite5mPerMillionUsd?: number | null;
  cacheWrite1hPerMillionUsd?: number | null;
  cacheStoragePerMillionPerHourUsd?: number | null;
  batchSupported: boolean;
  batchDiscountPercent: number | null;
  batchInputPerMillionUsd: number | null;
  batchOutputPerMillionUsd: number | null;
  longContextBracket?: LongContextPricingBracket;
  timeOfDayPricing?: TimeOfDayPricingSchedule;
  introductoryPricing?: IntroductoryPricingSchedule;
  regionalSurchargeNote?: string;
  pricingNotes?: string;
  pricingSourceUrl: string;
  verifiedAt: string;
}

export type ModelPricingInfo = ModelPricingUnavailable | ModelPricingVerified;

export interface ModelCatalogEntry {
  id: string;
  provider: ProviderId;
  displayName: string;
  tier: ModelTier;
  providerTierLabel: string;
  availabilityStatus: ModelAvailabilityStatus;
  recommendedForNewWorkloads: boolean;
  lifecycleNote?: string;
  contextWindowTokens: number | null;
  summary: string;
  docsUrl: string;
  pricing: ModelPricingInfo;
}

export type ModelPricingEntry = ModelCatalogEntry & {
  pricing: ModelPricingVerified;
};
