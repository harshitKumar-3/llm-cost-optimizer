import type {
  ModelAvailabilityStatus,
  ModelCatalogEntry,
  ModelPricingEntry,
  ModelTier,
  ProviderId,
  ProviderMetadata,
} from "@/types";

const AUDIT_VERIFIED_DATE = "2026-12-23";

export const PROVIDER_CATALOG: readonly ProviderMetadata[] = [
  {
    id: "openai",
    name: "OpenAI",
    categoryLabel: "Proprietary Frontier & Mini/Luna",
    shortDescription:
      "GPT-5.4 flagship/mini and GPT-6 Luna active lineup, plus historical deprecated GPT-5.4 nano migration reference.",
    docsUrl: "https://platform.openai.com/docs/models",
    pricingUrl: "https://openai.com/api/pricing/",
  },
  {
    id: "anthropic",
    name: "Anthropic",
    categoryLabel: "Claude API Family",
    shortDescription:
      "Active Claude lineup spanning Fable 5.2, Opus 5.6/5.5, Sonnet 5.6/5.5, and Haiku 5.5.",
    docsUrl: "https://docs.anthropic.com/en/docs/about-claude/models",
    pricingUrl: "https://platform.claude.com/docs/en/about-claude/pricing",
  },
  {
    id: "google_gemini",
    name: "Google Gemini",
    categoryLabel: "Gemini API Family",
    shortDescription:
      "Gemini 3.x models spanning Pro Preview, Flash, and Flash-Lite with 1M+ token context windows.",
    docsUrl: "https://ai.google.dev/gemini-api/docs/models",
    pricingUrl: "https://ai.google.dev/gemini-api/docs/pricing",
  },
  {
    id: "mistral",
    name: "Mistral",
    categoryLabel: "Mistral Commercial & Edge",
    shortDescription:
      "Mistral Large 4, Mistral Small 4, and Ministral 3 8B using official -latest API aliases.",
    docsUrl: "https://docs.mistral.ai/getting-started/models/models_overview/",
    pricingUrl: "https://mistral.ai/pricing",
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    categoryLabel: "DeepSeek API",
    shortDescription:
      "Active DeepSeek V4 Pro and DeepSeek Flash (V4.1-Flash) models with 1M context, context caching, and off-peak pricing.",
    docsUrl: "https://api-docs.deepseek.com/",
    pricingUrl: "https://api-docs.deepseek.com/quick_start/pricing",
  },
  {
    id: "together_ai",
    name: "Together AI",
    categoryLabel: "Hosted Open-Weight Models",
    shortDescription:
      "Serverless and dedicated open-weight inference across DeepSeek, Qwen, and Meta Llama 4 families.",
    docsUrl: "https://docs.together.ai/docs/serverless-models",
    pricingUrl: "https://www.together.ai/pricing",
  },
];

/**
 * Audited model catalog verified against official provider documentation.
 * Deprecated and legacy models remain selectable only as baseline "current" workloads
 * and are strictly excluded from active recommendations (recommendedForNewWorkloads = false).
 */
export const MODEL_CATALOG: readonly ModelCatalogEntry[] = [
  // ---------------------------------------------------------------------------
  // OpenAI
  // ---------------------------------------------------------------------------
  {
    id: "gpt-5.4",
    provider: "openai",
    displayName: "GPT-5.4",
    tier: "flagship",
    providerTierLabel: "Flagship (GPT-5.4)",
    availabilityStatus: "active",
    recommendedForNewWorkloads: true,
    contextWindowTokens: 1_050_000,
    summary:
      "OpenAI flagship model for complex reasoning, coding, and agentic workflows (272K standard window, 1.05M opt-in).",
    docsUrl: "https://platform.openai.com/docs/models",
    pricing: {
      status: "verified",
      currency: "USD",
      inputPerMillionUsd: 2.5,
      outputPerMillionUsd: 15.0,
      cachedInputPerMillionUsd: 0.25,
      batchSupported: true,
      batchDiscountPercent: 50,
      batchInputPerMillionUsd: 1.25,
      batchOutputPerMillionUsd: 7.5,
      longContextBracket: {
        thresholdInputTokens: 272_000,
        inputPerMillionUsd: 5.0,
        outputPerMillionUsd: 30.0,
        cachedInputPerMillionUsd: 0.5,
        batchInputPerMillionUsd: 2.5,
        batchOutputPerMillionUsd: 15.0,
        note: "Requests >272K input tokens bill all input, cached, and output tokens at 2x long-context rates ($5.00 in / $30.00 out / $0.50 cached).",
      },
      regionalSurchargeNote:
        "Regional data residency endpoints incur a +10% surcharge over global standard rates.",
      pricingNotes:
        "Standard rates apply <=272K input tokens; requests >272K double all token rates ($5.00 in / $30.00 out). Batch API applies 50% off.",
      pricingSourceUrl: "https://openai.com/api/pricing/",
      verifiedAt: AUDIT_VERIFIED_DATE,
    },
  },
  {
    id: "gpt-5.4-mini",
    provider: "openai",
    displayName: "GPT-5.4 mini",
    tier: "mid-tier",
    providerTierLabel: "Mini (GPT-5.4 mini)",
    availabilityStatus: "active",
    recommendedForNewWorkloads: true,
    contextWindowTokens: 400_000,
    summary:
      "Active high-efficiency OpenAI model for coding, multimodal tasks, and tool calling with a 400K context window.",
    docsUrl: "https://platform.openai.com/docs/models",
    pricing: {
      status: "verified",
      currency: "USD",
      inputPerMillionUsd: 0.75,
      outputPerMillionUsd: 4.5,
      cachedInputPerMillionUsd: 0.075,
      batchSupported: true,
      batchDiscountPercent: 50,
      batchInputPerMillionUsd: 0.375,
      batchOutputPerMillionUsd: 2.25,
      regionalSurchargeNote:
        "Regional data residency endpoints incur a +10% surcharge over global standard rates.",
      pricingNotes:
        "Flat rate across the full 400K context window; Batch API offers 50% off standard rates ($0.375 in / $2.25 out).",
      pricingSourceUrl: "https://openai.com/api/pricing/",
      verifiedAt: AUDIT_VERIFIED_DATE,
    },
  },
  {
    id: "gpt-6-luna",
    provider: "openai",
    displayName: "GPT-6 Luna",
    tier: "small-efficient",
    providerTierLabel: "Luna (GPT-6 Luna)",
    availabilityStatus: "active",
    recommendedForNewWorkloads: true,
    lifecycleNote:
      "Recommended replacement for deprecated gpt-5.4-nano; standard rates apply up to 272K input tokens within a 1,050,000-token context window.",
    contextWindowTokens: 1_050_000,
    summary:
      "Active cost-sensitive OpenAI tier for high-throughput automated tasks, classification, and extraction across up to 1.05M context.",
    docsUrl: "https://platform.openai.com/docs/models",
    pricing: {
      status: "verified",
      currency: "USD",
      inputPerMillionUsd: 0.1,
      outputPerMillionUsd: 0.5,
      cachedInputPerMillionUsd: 0.01,
      batchSupported: true,
      batchDiscountPercent: 50,
      batchInputPerMillionUsd: 0.05,
      batchOutputPerMillionUsd: 0.25,
      longContextBracket: {
        thresholdInputTokens: 272_000,
        inputPerMillionUsd: 0.2,
        outputPerMillionUsd: 0.75,
        cachedInputPerMillionUsd: 0.02,
        batchInputPerMillionUsd: null,
        batchOutputPerMillionUsd: null,
        note: "Requests >272K input tokens scale to $0.20 input / $0.75 output / $0.02 cached input across the request; batch rates above 272K are not separately verified.",
      },
      regionalSurchargeNote:
        "Regional data residency endpoints incur a +10% surcharge over global standard rates.",
      pricingNotes:
        "Standard rates apply <=272K input tokens; >272K requests scale to $0.20 in / $0.75 out / $0.02 cached. Batch/Flex offers 50% off standard rates.",
      pricingSourceUrl: "https://openai.com/api/pricing/",
      verifiedAt: AUDIT_VERIFIED_DATE,
    },
  },
  {
    id: "gpt-5.4-nano",
    provider: "openai",
    displayName: "GPT-5.4 nano",
    tier: "small-efficient",
    providerTierLabel: "Nano (Deprecated)",
    availabilityStatus: "deprecated",
    recommendedForNewWorkloads: false,
    lifecycleNote:
      "Deprecated on Oct 1, 2026 with scheduled API shutdown on Apr 1, 2027. Migrate to gpt-6-luna. Historical rates preserved for baseline comparison only.",
    contextWindowTokens: 400_000,
    summary:
      "Deprecated compact OpenAI model; retained only so existing workloads can benchmark migration off it.",
    docsUrl: "https://platform.openai.com/docs/deprecations",
    pricing: {
      status: "verified",
      currency: "USD",
      inputPerMillionUsd: 0.2,
      outputPerMillionUsd: 1.25,
      cachedInputPerMillionUsd: 0.02,
      batchSupported: true,
      batchDiscountPercent: 50,
      batchInputPerMillionUsd: 0.1,
      batchOutputPerMillionUsd: 0.625,
      pricingNotes:
        "Historical/deprecation-window pricing (deprecated 2026-10-01; shutdown 2027-04-01). Not eligible for active recommendations.",
      pricingSourceUrl: "https://openai.com/api/pricing/",
      verifiedAt: AUDIT_VERIFIED_DATE,
    },
  },

  // ---------------------------------------------------------------------------
  // Anthropic
  // ---------------------------------------------------------------------------
  {
    id: "claude-fable-5-2",
    provider: "anthropic",
    displayName: "Claude Fable 5.2",
    tier: "flagship",
    providerTierLabel: "Claude Fable (Frontier Reasoning)",
    availabilityStatus: "active",
    recommendedForNewWorkloads: true,
    contextWindowTokens: 1_000_000,
    summary:
      "Anthropic top-tier reasoning model for complex long-horizon agentic work with 1M context.",
    docsUrl: "https://docs.anthropic.com/en/docs/about-claude/models",
    pricing: {
      status: "verified",
      currency: "USD",
      inputPerMillionUsd: 8.0,
      outputPerMillionUsd: 40.0,
      cachedInputPerMillionUsd: 0.2,
      cacheWrite5mPerMillionUsd: 10.0,
      cacheWrite1hPerMillionUsd: 16.0,
      batchSupported: true,
      batchDiscountPercent: 50,
      batchInputPerMillionUsd: 4.0,
      batchOutputPerMillionUsd: 20.0,
      regionalSurchargeNote:
        "US-only inference (inference_geo: 'us') applies a 1.1x multiplier across input, output, cache read, and cache write tokens.",
      pricingNotes:
        "Cache read: $0.20/1M; cache writes cost $10.00/1M (5m TTL, 1.25x) or $16.00/1M (1h TTL, 2.0x). Uniform pricing up to 1M context; Fast mode costs 2x ($16/$80).",
      pricingSourceUrl:
        "https://platform.claude.com/docs/en/about-claude/pricing",
      verifiedAt: AUDIT_VERIFIED_DATE,
    },
  },
  {
    id: "claude-opus-5-6",
    provider: "anthropic",
    displayName: "Claude Opus 5.6",
    tier: "flagship",
    providerTierLabel: "Claude Opus (Current 5.6)",
    availabilityStatus: "active",
    recommendedForNewWorkloads: true,
    lifecycleNote: "Current Opus release (introduced Dec 21, 2026).",
    contextWindowTokens: 1_000_000,
    summary:
      "Latest flagship Claude Opus 5.6 model for long-running agentic coding and complex knowledge work.",
    docsUrl: "https://docs.anthropic.com/en/docs/about-claude/models",
    pricing: {
      status: "verified",
      currency: "USD",
      inputPerMillionUsd: 4.0,
      outputPerMillionUsd: 20.0,
      cachedInputPerMillionUsd: 0.2,
      cacheWrite5mPerMillionUsd: 5.0,
      cacheWrite1hPerMillionUsd: 8.0,
      batchSupported: true,
      batchDiscountPercent: 50,
      batchInputPerMillionUsd: 2.0,
      batchOutputPerMillionUsd: 10.0,
      regionalSurchargeNote:
        "US-only inference (inference_geo: 'us') applies a 1.1x multiplier.",
      pricingNotes:
        "Cache read: $0.20/1M (5% of base input); cache writes cost $5.00/1M (5m TTL, 1.25x) or $8.00/1M (1h TTL, 2.0x). Flat rate across 1M context.",
      pricingSourceUrl:
        "https://platform.claude.com/docs/en/about-claude/pricing",
      verifiedAt: AUDIT_VERIFIED_DATE,
    },
  },
  {
    id: "claude-sonnet-5-6",
    provider: "anthropic",
    displayName: "Claude Sonnet 5.6",
    tier: "mid-tier",
    providerTierLabel: "Claude Sonnet (Current 5.6)",
    availabilityStatus: "active",
    recommendedForNewWorkloads: true,
    lifecycleNote: "Current Sonnet release (introduced Dec 21, 2026).",
    contextWindowTokens: 1_000_000,
    summary:
      "Latest balanced Claude Sonnet 5.6 tier combining strong intelligence and responsive latency across 1M context.",
    docsUrl: "https://docs.anthropic.com/en/docs/about-claude/models",
    pricing: {
      status: "verified",
      currency: "USD",
      inputPerMillionUsd: 2.0,
      outputPerMillionUsd: 10.0,
      cachedInputPerMillionUsd: 0.1,
      cacheWrite5mPerMillionUsd: 2.5,
      cacheWrite1hPerMillionUsd: 4.0,
      batchSupported: true,
      batchDiscountPercent: 50,
      batchInputPerMillionUsd: 1.0,
      batchOutputPerMillionUsd: 5.0,
      regionalSurchargeNote:
        "US-only inference (inference_geo: 'us') applies a 1.1x multiplier.",
      pricingNotes:
        "Cache read: $0.10/1M (5% of base input); cache writes cost $2.50/1M (5m TTL, 1.25x) or $4.00/1M (1h TTL, 2.0x). Flat rate across 1M context.",
      pricingSourceUrl:
        "https://platform.claude.com/docs/en/about-claude/pricing",
      verifiedAt: AUDIT_VERIFIED_DATE,
    },
  },
  {
    id: "claude-haiku-5-5",
    provider: "anthropic",
    displayName: "Claude Haiku 5.5",
    tier: "small-efficient",
    providerTierLabel: "Claude Haiku",
    availabilityStatus: "active",
    recommendedForNewWorkloads: true,
    contextWindowTokens: 1_000_000,
    summary:
      "Fastest active Claude tier for high-volume, latency-sensitive operations.",
    docsUrl: "https://docs.anthropic.com/en/docs/about-claude/models",
    pricing: {
      status: "verified",
      currency: "USD",
      inputPerMillionUsd: 0.1,
      outputPerMillionUsd: 0.5,
      cachedInputPerMillionUsd: 0.01,
      cacheWrite5mPerMillionUsd: 0.125,
      cacheWrite1hPerMillionUsd: 0.2,
      batchSupported: true,
      batchDiscountPercent: 50,
      batchInputPerMillionUsd: 0.05,
      batchOutputPerMillionUsd: 0.25,
      longContextBracket: {
        thresholdInputTokens: 100_000,
        inputPerMillionUsd: 0.5,
        outputPerMillionUsd: 2.5,
        cachedInputPerMillionUsd: 0.05,
        cacheWrite5mPerMillionUsd: 0.625,
        cacheWrite1hPerMillionUsd: 1.0,
        batchInputPerMillionUsd: 0.25,
        batchOutputPerMillionUsd: 1.25,
        note: "Prompts >100K tokens step up 5x to $0.50 input / $2.50 output / $0.05 cache read / $0.625 (5m) or $1.00 (1h) cache write.",
      },
      regionalSurchargeNote:
        "US-only inference (inference_geo: 'us') applies a 1.1x multiplier.",
      pricingNotes:
        "<=100K tokens: $0.10 in / $0.50 out / $0.01 cache read / $0.125 (5m) or $0.20 (1h) cache write. >100K tokens: $0.50 in / $2.50 out / $0.05 cache read.",
      pricingSourceUrl:
        "https://platform.claude.com/docs/en/about-claude/pricing",
      verifiedAt: AUDIT_VERIFIED_DATE,
    },
  },
  {
    id: "claude-opus-5-5",
    provider: "anthropic",
    displayName: "Claude Opus 5.5",
    tier: "flagship",
    providerTierLabel: "Claude Opus 5.5",
    availabilityStatus: "active",
    recommendedForNewWorkloads: true,
    lifecycleNote:
      "Released Sept 22, 2026; listed as active on Anthropic's official model deprecations page (retirement floor not sooner than Sept 22, 2027).",
    contextWindowTokens: 1_000_000,
    summary:
      "Active Claude Opus 5.5 model supporting 1M token context; newer claude-opus-5-6 is also available.",
    docsUrl:
      "https://platform.claude.com/docs/en/about-claude/model-deprecations",
    pricing: {
      status: "verified",
      currency: "USD",
      inputPerMillionUsd: 4.0,
      outputPerMillionUsd: 20.0,
      cachedInputPerMillionUsd: 0.2,
      cacheWrite5mPerMillionUsd: 5.0,
      cacheWrite1hPerMillionUsd: 8.0,
      batchSupported: true,
      batchDiscountPercent: 50,
      batchInputPerMillionUsd: 2.0,
      batchOutputPerMillionUsd: 10.0,
      regionalSurchargeNote:
        "US-only inference (inference_geo: 'us') applies a 1.1x multiplier.",
      pricingNotes:
        "Active Opus 5.5 pricing (released 2026-09-22). Cache read $0.20/1M; 5m/1h cache writes cost $5.00/$8.00 per 1M.",
      pricingSourceUrl:
        "https://platform.claude.com/docs/en/about-claude/pricing",
      verifiedAt: AUDIT_VERIFIED_DATE,
    },
  },
  {
    id: "claude-sonnet-5-5",
    provider: "anthropic",
    displayName: "Claude Sonnet 5.5",
    tier: "mid-tier",
    providerTierLabel: "Claude Sonnet 5.5",
    availabilityStatus: "active",
    recommendedForNewWorkloads: true,
    lifecycleNote:
      "Active Claude Sonnet 5.5 model; newer claude-sonnet-5-6 is also available.",
    contextWindowTokens: 1_000_000,
    summary:
      "Active Claude Sonnet 5.5 model supporting 1M token context across the Claude API and cloud partners.",
    docsUrl:
      "https://platform.claude.com/docs/en/about-claude/model-deprecations",
    pricing: {
      status: "verified",
      currency: "USD",
      inputPerMillionUsd: 2.0,
      outputPerMillionUsd: 10.0,
      cachedInputPerMillionUsd: 0.1,
      cacheWrite5mPerMillionUsd: 2.5,
      cacheWrite1hPerMillionUsd: 4.0,
      batchSupported: true,
      batchDiscountPercent: 50,
      batchInputPerMillionUsd: 1.0,
      batchOutputPerMillionUsd: 5.0,
      regionalSurchargeNote:
        "US-only inference (inference_geo: 'us') applies a 1.1x multiplier.",
      pricingNotes:
        "Active Sonnet 5.5 pricing. Cache read $0.10/1M; 5m/1h cache writes cost $2.50/$4.00 per 1M.",
      pricingSourceUrl:
        "https://platform.claude.com/docs/en/about-claude/pricing",
      verifiedAt: AUDIT_VERIFIED_DATE,
    },
  },

  // ---------------------------------------------------------------------------
  // Google Gemini
  // ---------------------------------------------------------------------------
  {
    id: "gemini-3.1-pro-preview",
    provider: "google_gemini",
    displayName: "Gemini 3.1 Pro Preview",
    tier: "flagship",
    providerTierLabel: "Pro (Preview)",
    availabilityStatus: "preview",
    recommendedForNewWorkloads: true,
    contextWindowTokens: 1_048_576,
    summary:
      "Flagship Gemini reasoning preview model optimized for software engineering and multi-step agentic workflows.",
    docsUrl: "https://ai.google.dev/gemini-api/docs/models",
    pricing: {
      status: "verified",
      currency: "USD",
      inputPerMillionUsd: 2.0,
      outputPerMillionUsd: 12.0,
      cachedInputPerMillionUsd: 0.2,
      cacheStoragePerMillionPerHourUsd: 4.5,
      batchSupported: true,
      batchDiscountPercent: 50,
      batchInputPerMillionUsd: 1.0,
      batchOutputPerMillionUsd: 6.0,
      longContextBracket: {
        thresholdInputTokens: 200_000,
        inputPerMillionUsd: 4.0,
        outputPerMillionUsd: 18.0,
        cachedInputPerMillionUsd: 0.4,
        batchInputPerMillionUsd: 2.0,
        batchOutputPerMillionUsd: 9.0,
        note: "Prompts >200K tokens step up to $4.00 input / $18.00 output / $0.40 cached input (Batch 50% off: $2.00 / $9.00).",
      },
      pricingNotes:
        "Rates <=200K tokens; >200K tokens bill $4.00 in / $18.00 out / $0.40 cached. Context cache storage ($4.50/1M/hr) is not included in workload token estimates.",
      pricingSourceUrl: "https://ai.google.dev/gemini-api/docs/pricing",
      verifiedAt: AUDIT_VERIFIED_DATE,
    },
  },
  {
    id: "gemini-3.8-flash",
    provider: "google_gemini",
    displayName: "Gemini 3.8 Flash",
    tier: "mid-tier",
    providerTierLabel: "Flash",
    availabilityStatus: "active",
    recommendedForNewWorkloads: true,
    lifecycleNote:
      "Current rate is Introductory Pricing ($0.75 in / $3.75 out) valid through Dec 31, 2026; standard pricing ($1.50 in / $7.50 out) takes effect Jan 1, 2027.",
    contextWindowTokens: 1_048_576,
    summary:
      "Production Flash model delivering strong multimodal and agentic performance at high speed.",
    docsUrl: "https://ai.google.dev/gemini-api/docs/models",
    pricing: {
      status: "verified",
      currency: "USD",
      inputPerMillionUsd: 0.75,
      outputPerMillionUsd: 3.75,
      cachedInputPerMillionUsd: 0.075,
      cacheStoragePerMillionPerHourUsd: 0.5,
      batchSupported: true,
      batchDiscountPercent: 50,
      batchInputPerMillionUsd: 0.375,
      batchOutputPerMillionUsd: 1.875,
      introductoryPricing: {
        expiresOn: "2026-12-31",
        label: "Introductory pricing (expires 2026-12-31)",
        standardRateEffectiveDate: "2027-01-01",
        standardInputPerMillionUsd: 1.5,
        standardOutputPerMillionUsd: 7.5,
        standardCachedInputPerMillionUsd: 0.15,
        standardBatchInputPerMillionUsd: 0.75,
        standardBatchOutputPerMillionUsd: 3.75,
        standardCacheStoragePerMillionPerHourUsd: 1.0,
        note: "Active introductory rates ($0.75 in / $3.75 out / $0.075 cached / $0.50/1M/hr storage) expire Dec 31, 2026 and double on Jan 1, 2027 ($1.50 in / $7.50 out / $0.15 cached / $1.00/1M/hr storage).",
      },
      pricingNotes:
        "Introductory rate active today through Dec 31, 2026 ($0.75 in / $3.75 out / $0.075 cached). Future Jan 1, 2027 standard rates ($1.50/$7.50) are excluded from today's spend.",
      pricingSourceUrl: "https://ai.google.dev/gemini-api/docs/pricing",
      verifiedAt: AUDIT_VERIFIED_DATE,
    },
  },
  {
    id: "gemini-3.5-flash-lite",
    provider: "google_gemini",
    displayName: "Gemini 3.5 Flash-Lite",
    tier: "small-efficient",
    providerTierLabel: "Flash-Lite",
    availabilityStatus: "active",
    recommendedForNewWorkloads: true,
    contextWindowTokens: 1_048_576,
    summary:
      "Lightweight, low-latency Gemini tier tailored for high-throughput execution and simple tasks.",
    docsUrl: "https://ai.google.dev/gemini-api/docs/models",
    pricing: {
      status: "verified",
      currency: "USD",
      inputPerMillionUsd: 0.3,
      outputPerMillionUsd: 2.5,
      cachedInputPerMillionUsd: 0.03,
      cacheStoragePerMillionPerHourUsd: 1.0,
      batchSupported: true,
      batchDiscountPercent: 50,
      batchInputPerMillionUsd: 0.15,
      batchOutputPerMillionUsd: 1.25,
      pricingNotes:
        "Context cache storage ($1.00/1M tokens/hr) is not included in workload token estimates.",
      pricingSourceUrl: "https://ai.google.dev/gemini-api/docs/pricing",
      verifiedAt: AUDIT_VERIFIED_DATE,
    },
  },

  // ---------------------------------------------------------------------------
  // Mistral
  // ---------------------------------------------------------------------------
  {
    id: "mistral-large-latest",
    provider: "mistral",
    displayName: "Mistral Large (Large 4)",
    tier: "flagship",
    providerTierLabel: "Premier / Large",
    availabilityStatus: "active",
    recommendedForNewWorkloads: true,
    contextWindowTokens: null,
    summary:
      "Flagship Mistral alias pointing to the current Mistral Large 4 model for complex reasoning and code.",
    docsUrl: "https://docs.mistral.ai/getting-started/models/models_overview/",
    pricing: {
      status: "verified",
      currency: "USD",
      inputPerMillionUsd: 0.7,
      outputPerMillionUsd: 2.1,
      cachedInputPerMillionUsd: 0.07,
      batchSupported: true,
      batchDiscountPercent: 50,
      batchInputPerMillionUsd: 0.35,
      batchOutputPerMillionUsd: 1.05,
      regionalSurchargeNote:
        "Mistral regional EU/US inference endpoints carry a +10% surcharge over standard global pricing.",
      pricingNotes:
        "Batch processing offers 50% off standard rates; regional EU/US endpoints incur +10%.",
      pricingSourceUrl: "https://mistral.ai/pricing",
      verifiedAt: AUDIT_VERIFIED_DATE,
    },
  },
  {
    id: "mistral-small-latest",
    provider: "mistral",
    displayName: "Mistral Small (Small 4)",
    tier: "mid-tier",
    providerTierLabel: "Small (Production Mid-tier)",
    availabilityStatus: "active",
    recommendedForNewWorkloads: true,
    contextWindowTokens: 262_144,
    summary:
      "Active Mistral Small 4 production alias (replaces deprecated Mistral Medium tiers) with 256K context.",
    docsUrl: "https://docs.mistral.ai/getting-started/models/models_overview/",
    pricing: {
      status: "verified",
      currency: "USD",
      inputPerMillionUsd: 0.15,
      outputPerMillionUsd: 0.6,
      cachedInputPerMillionUsd: null,
      batchSupported: true,
      batchDiscountPercent: 50,
      batchInputPerMillionUsd: 0.075,
      batchOutputPerMillionUsd: 0.3,
      regionalSurchargeNote:
        "Mistral regional EU/US inference endpoints carry a +10% surcharge over standard global pricing.",
      pricingNotes:
        "Cached input rate not listed on Mistral official pricing table; Batch API applies 50% discount.",
      pricingSourceUrl: "https://mistral.ai/pricing",
      verifiedAt: AUDIT_VERIFIED_DATE,
    },
  },
  {
    id: "ministral-8b-latest",
    provider: "mistral",
    displayName: "Ministral 8B (Ministral 3)",
    tier: "small-efficient",
    providerTierLabel: "Ministral Edge (8B)",
    availabilityStatus: "active",
    recommendedForNewWorkloads: true,
    contextWindowTokens: 262_144,
    summary:
      "Compact 8B edge-oriented Mistral model for rapid extraction and classification with 256K context.",
    docsUrl: "https://docs.mistral.ai/getting-started/models/models_overview/",
    pricing: {
      status: "verified",
      currency: "USD",
      inputPerMillionUsd: 0.15,
      outputPerMillionUsd: 0.15,
      cachedInputPerMillionUsd: null,
      batchSupported: true,
      batchDiscountPercent: 50,
      batchInputPerMillionUsd: 0.075,
      batchOutputPerMillionUsd: 0.075,
      regionalSurchargeNote:
        "Mistral regional EU/US inference endpoints carry a +10% surcharge over standard global pricing.",
      pricingNotes:
        "Cached input rate not listed on Mistral official pricing table; Batch API applies 50% discount.",
      pricingSourceUrl: "https://mistral.ai/pricing",
      verifiedAt: AUDIT_VERIFIED_DATE,
    },
  },

  // ---------------------------------------------------------------------------
  // DeepSeek
  // ---------------------------------------------------------------------------
  {
    id: "deepseek-flash",
    provider: "deepseek",
    displayName: "DeepSeek Flash (V4.1-Flash)",
    tier: "small-efficient",
    providerTierLabel: "DeepSeek Flash",
    availabilityStatus: "active",
    recommendedForNewWorkloads: true,
    contextWindowTokens: 1_000_000,
    summary:
      "Active DeepSeek V4.1-Flash model with 1M context window, multimodal understanding, and context caching.",
    docsUrl: "https://api-docs.deepseek.com/",
    pricing: {
      status: "verified",
      currency: "USD",
      inputPerMillionUsd: 0.3,
      outputPerMillionUsd: 1.2,
      cachedInputPerMillionUsd: 0.006,
      batchSupported: false,
      batchDiscountPercent: null,
      batchInputPerMillionUsd: null,
      batchOutputPerMillionUsd: null,
      timeOfDayPricing: {
        defaultWindow: "peak",
        peakWindowsUtc:
          "01:00–04:00 UTC and 06:00–10:00 UTC, Mon–Fri (excl. Chinese public holidays)",
        offPeakDiscountPercent: 50,
        offPeakInputPerMillionUsd: 0.15,
        offPeakOutputPerMillionUsd: 0.6,
        offPeakCachedInputPerMillionUsd: 0.003,
        note: "DeepSeek separates cache-miss ($0.30 peak / $0.15 off-peak) and cache-hit ($0.006 peak / $0.003 off-peak) input rates, plus output ($1.20 peak / $0.60 off-peak).",
      },
      pricingNotes:
        "Peak-rate estimation shown ($0.30 cache-miss / $0.006 cache-hit / $1.20 output). Off-peak UTC windows & weekends are 50% lower ($0.15 / $0.003 / $0.60). No Batch API offered.",
      pricingSourceUrl: "https://api-docs.deepseek.com/quick_start/pricing",
      verifiedAt: AUDIT_VERIFIED_DATE,
    },
  },
  {
    id: "deepseek-v4-pro",
    provider: "deepseek",
    displayName: "DeepSeek V4 Pro",
    tier: "flagship",
    providerTierLabel: "DeepSeek V4 Pro (DeepSeek-V4-Pro-0813)",
    availabilityStatus: "active",
    recommendedForNewWorkloads: true,
    lifecycleNote:
      "Listed as a supported model on DeepSeek's official pricing page (text-only; 1M context).",
    contextWindowTokens: 1_000_000,
    summary:
      "Active DeepSeek-V4-Pro-0813 text model listed on DeepSeek's official API pricing table with 1M context.",
    docsUrl: "https://api-docs.deepseek.com/quick_start/pricing",
    pricing: {
      status: "verified",
      currency: "USD",
      inputPerMillionUsd: 1.32,
      outputPerMillionUsd: 3.96,
      cachedInputPerMillionUsd: 0.044,
      batchSupported: false,
      batchDiscountPercent: null,
      batchInputPerMillionUsd: null,
      batchOutputPerMillionUsd: null,
      timeOfDayPricing: {
        defaultWindow: "peak",
        peakWindowsUtc:
          "01:00–04:00 UTC and 06:00–10:00 UTC, Mon–Fri (excl. Chinese public holidays)",
        offPeakDiscountPercent: 50,
        offPeakInputPerMillionUsd: 0.66,
        offPeakOutputPerMillionUsd: 1.98,
        offPeakCachedInputPerMillionUsd: 0.022,
        note: "DeepSeek separates cache-miss ($1.32 peak / $0.66 off-peak) and cache-hit ($0.044 peak / $0.022 off-peak) input rates, plus output ($3.96 peak / $1.98 off-peak).",
      },
      pricingNotes:
        "Peak-rate estimation shown ($1.32 cache-miss / $0.044 cache-hit / $3.96 output). Off-peak UTC windows & weekends are 50% lower ($0.66 / $0.022 / $1.98). No Batch API offered.",
      pricingSourceUrl: "https://api-docs.deepseek.com/quick_start/pricing",
      verifiedAt: AUDIT_VERIFIED_DATE,
    },
  },

  // ---------------------------------------------------------------------------
  // Together AI (Hosted Open-Weight Models)
  // ---------------------------------------------------------------------------
  {
    id: "deepseek-ai/DeepSeek-V4.1-Flash",
    provider: "together_ai",
    displayName: "DeepSeek V4.1 Flash (Base / 1017 FP8)",
    tier: "mid-tier",
    providerTierLabel: "Serverless Open-Weight (Standard FP8)",
    availabilityStatus: "active",
    recommendedForNewWorkloads: true,
    lifecycleNote:
      "Base/1017 FP8 checkpoint ($0.30/$1.20). Distinct from newer FP4 checkpoint deepseek-ai/DeepSeek-V4.1-Flash-1214 ($0.24/$0.96).",
    contextWindowTokens: 1_000_000,
    summary:
      "Active hosted DeepSeek V4.1 Flash base/1017 FP8 serverless endpoint on Together AI with 1M context and prefix caching.",
    docsUrl: "https://docs.together.ai/docs/serverless-models",
    pricing: {
      status: "verified",
      currency: "USD",
      inputPerMillionUsd: 0.3,
      outputPerMillionUsd: 1.2,
      cachedInputPerMillionUsd: 0.006,
      batchSupported: false,
      batchDiscountPercent: null,
      batchInputPerMillionUsd: null,
      batchOutputPerMillionUsd: null,
      regionalSurchargeNote:
        "US-only endpoints (us-api.together.ai) carry a +25% surcharge ($0.375 in / $1.50 out / $0.0075 cached). Distinct -1017-fast ($0.60/$2.40) and -1017-spot ($0.20/$0.80) variants exist.",
      pricingNotes:
        "Standard FP8 serverless rate on together.ai; US geo endpoints add +25%. Model-specific Batch API eligibility is not confirmed on public rate table.",
      pricingSourceUrl: "https://www.together.ai/pricing",
      verifiedAt: AUDIT_VERIFIED_DATE,
    },
  },
  {
    id: "deepseek-ai/DeepSeek-V4.1-Flash-1214",
    provider: "together_ai",
    displayName: "DeepSeek V4.1 Flash 1214 (FP4)",
    tier: "mid-tier",
    providerTierLabel: "Serverless Open-Weight (1214 FP4)",
    availabilityStatus: "active",
    recommendedForNewWorkloads: true,
    lifecycleNote:
      "Dec 14 checkpoint (FP4 quantization, enhanced parallel tool calling) billed separately from base/1017 FP8 ($0.30/$1.20). Fast NVFP4 tier (-1214-fast) costs $0.48/$1.92.",
    contextWindowTokens: 1_000_000,
    summary:
      "Newer Dec 14 DeepSeek V4.1 Flash FP4 serverless endpoint on Together AI with 1M context and lower token pricing.",
    docsUrl: "https://docs.together.ai/docs/serverless-models",
    pricing: {
      status: "verified",
      currency: "USD",
      inputPerMillionUsd: 0.24,
      outputPerMillionUsd: 0.96,
      cachedInputPerMillionUsd: 0.0048,
      batchSupported: false,
      batchDiscountPercent: null,
      batchInputPerMillionUsd: null,
      batchOutputPerMillionUsd: null,
      regionalSurchargeNote:
        "US-only endpoints carry a +25% surcharge; -1214-fast (NVFP4) carries 2x pricing ($0.48 in / $1.92 out / $0.0096 cached).",
      pricingNotes:
        "Standard 1214 FP4 serverless rate ($0.24 in / $0.96 out / $0.0048 cached) on together.ai. Batch API eligibility for this checkpoint is unconfirmed.",
      pricingSourceUrl: "https://www.together.ai/pricing",
      verifiedAt: AUDIT_VERIFIED_DATE,
    },
  },
  {
    id: "Qwen/Qwen3.5-9B",
    provider: "together_ai",
    displayName: "Qwen 3.5 9B",
    tier: "small-efficient",
    providerTierLabel: "Compact 9B Open-Weight (Serverless)",
    availabilityStatus: "active",
    recommendedForNewWorkloads: true,
    contextWindowTokens: 262_144,
    summary:
      "Active compact 9B open-weight model on Together AI serverless with 262K context for low-latency tasks.",
    docsUrl: "https://docs.together.ai/docs/serverless-models",
    pricing: {
      status: "verified",
      currency: "USD",
      inputPerMillionUsd: 0.17,
      outputPerMillionUsd: 0.25,
      cachedInputPerMillionUsd: null,
      batchSupported: false,
      batchDiscountPercent: null,
      batchInputPerMillionUsd: null,
      batchOutputPerMillionUsd: null,
      regionalSurchargeNote:
        "US-only regional endpoints on Together AI may carry a +25% surcharge.",
      pricingNotes:
        "Standard serverless per-1M rates verified on together.ai; cached input and model-specific Batch API rates are not published for this model.",
      pricingSourceUrl: "https://www.together.ai/pricing",
      verifiedAt: AUDIT_VERIFIED_DATE,
    },
  },
  {
    id: "Qwen/Qwen3.5-397B-A17B",
    provider: "together_ai",
    displayName: "Qwen 3.5 397B A17B",
    tier: "flagship",
    providerTierLabel: "Large Open-Weight MoE (Deprecated Serverless)",
    availabilityStatus: "deprecated",
    recommendedForNewWorkloads: false,
    lifecycleNote:
      "Deprecated / removed from active instant serverless inference on Together AI. Excluded from cost comparisons and recommendations.",
    contextWindowTokens: null,
    summary:
      "Deprecated on Together AI instant serverless inference; retained only as an unavailable baseline reference.",
    docsUrl: "https://docs.together.ai/docs/serverless-models",
    pricing: {
      status: "unavailable",
      currency: "USD",
      pricingSourceUrl: "https://www.together.ai/pricing",
      verifiedAt: AUDIT_VERIFIED_DATE,
      note: "Removed from active serverless pricing on Together AI; excluded from cost comparisons.",
    },
  },
  {
    id: "meta-llama/Llama-4-Maverick-17B-128E-Instruct",
    provider: "together_ai",
    displayName: "Llama 4 Maverick 17B-128E",
    tier: "mid-tier",
    providerTierLabel: "Dedicated Hardware / Unavailable Serverless Rate",
    availabilityStatus: "unavailable",
    recommendedForNewWorkloads: false,
    lifecycleNote:
      "No public serverless per-1M-token rate card published on Together AI (mapped primarily to dedicated GPU endpoints). Excluded from comparisons.",
    contextWindowTokens: null,
    summary:
      "Meta Llama 4 Maverick MoE model on Together AI without a verified public serverless token rate card.",
    docsUrl: "https://docs.together.ai/docs/serverless-models",
    pricing: {
      status: "unavailable",
      currency: "USD",
      pricingSourceUrl: "https://www.together.ai/pricing",
      verifiedAt: AUDIT_VERIFIED_DATE,
      note: "Billed primarily via dedicated hardware endpoints rather than a fixed public serverless token rate.",
    },
  },
  {
    id: "meta-llama/Llama-4-Scout-17B-16E-Instruct",
    provider: "together_ai",
    displayName: "Llama 4 Scout 17B-16E",
    tier: "small-efficient",
    providerTierLabel: "Dedicated Hardware / Unavailable Serverless Rate",
    availabilityStatus: "unavailable",
    recommendedForNewWorkloads: false,
    lifecycleNote:
      "No public serverless per-1M-token rate card published on Together AI. Excluded from cost comparisons and recommendations.",
    contextWindowTokens: null,
    summary:
      "Meta Llama 4 Scout open-weight model on Together AI without a verified public serverless token rate card.",
    docsUrl: "https://docs.together.ai/docs/serverless-models",
    pricing: {
      status: "unavailable",
      currency: "USD",
      pricingSourceUrl: "https://www.together.ai/pricing",
      verifiedAt: AUDIT_VERIFIED_DATE,
      note: "Public serverless per-1M-token rate not published on Together AI official pricing page.",
    },
  },
];

export function getProviders(): readonly ProviderMetadata[] {
  return PROVIDER_CATALOG;
}

export function getProviderById(
  providerId: ProviderId,
): ProviderMetadata | undefined {
  return PROVIDER_CATALOG.find((provider) => provider.id === providerId);
}

export function getAllCatalogModels(): readonly ModelCatalogEntry[] {
  return MODEL_CATALOG;
}

export function getModelsByProvider(
  providerId: ProviderId,
): readonly ModelCatalogEntry[] {
  return MODEL_CATALOG.filter((model) => model.provider === providerId);
}

export function getModelById(modelId: string): ModelCatalogEntry | undefined {
  return MODEL_CATALOG.find((model) => model.id === modelId);
}

/**
 * Returns only active or preview models with verified pricing that are eligible
 * for new workload recommendations. Deprecated, unavailable, and unverified models
 * are strictly excluded.
 */
export function getRecommendedModels(): readonly ModelPricingEntry[] {
  return MODEL_CATALOG.filter(
    (model): model is ModelPricingEntry =>
      model.recommendedForNewWorkloads &&
      model.pricing.status === "verified" &&
      (model.availabilityStatus === "active" ||
        model.availabilityStatus === "preview"),
  );
}

export function getRecommendedModelsWithVerifiedPricing(): readonly ModelPricingEntry[] {
  return getRecommendedModels();
}

export function getDefaultModelForProvider(
  providerId: ProviderId,
): ModelCatalogEntry | undefined {
  const recommended = getRecommendedModels().filter(
    (model) => model.provider === providerId,
  );
  return (
    recommended.find((model) => model.tier === "mid-tier") ?? recommended[0]
  );
}

export function isValidProviderModelPair(
  providerId: ProviderId,
  modelId: string,
): boolean {
  return MODEL_CATALOG.some(
    (model) => model.provider === providerId && model.id === modelId,
  );
}

export function getModelsByTier(tier: ModelTier): readonly ModelCatalogEntry[] {
  return MODEL_CATALOG.filter((entry) => entry.tier === tier);
}

export function getVerifiedModels(): readonly ModelPricingEntry[] {
  return MODEL_CATALOG.filter(
    (entry): entry is ModelPricingEntry => entry.pricing.status === "verified",
  );
}

export function formatModelTierLabel(tier: ModelTier): string {
  switch (tier) {
    case "flagship":
      return "Flagship";
    case "mid-tier":
      return "Mid-tier";
    case "small-efficient":
      return "Small / Efficient";
  }
}

export function formatAvailabilityStatusLabel(
  status: ModelAvailabilityStatus,
): string {
  switch (status) {
    case "active":
      return "Active";
    case "preview":
      return "Preview";
    case "deprecated":
      return "Deprecated";
    case "unavailable":
      return "Unavailable";
  }
}
