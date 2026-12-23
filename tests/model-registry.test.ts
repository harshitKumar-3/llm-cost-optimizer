import { describe, expect, it } from "vitest";
import { optimizeWorkloadCost } from "@/lib/cost-engine";
import {
  getAllCatalogModels,
  getDefaultModelForProvider,
  getModelById,
  getModelsByProvider,
  getProviders,
  getRecommendedModels,
  getRecommendedModelsWithVerifiedPricing,
  getVerifiedModels,
  isValidProviderModelPair,
} from "@/lib/models/pricing-registry";

describe("model registry audit & pricing metadata", () => {
  it("registers all six required provider categories with active recommended default models", () => {
    const providers = getProviders();
    expect(providers.map((p) => p.id)).toEqual([
      "openai",
      "anthropic",
      "google_gemini",
      "mistral",
      "deepseek",
      "together_ai",
    ]);

    for (const provider of providers) {
      expect(provider.docsUrl.startsWith("https://")).toBe(true);
      expect(provider.pricingUrl.startsWith("https://")).toBe(true);
      const models = getModelsByProvider(provider.id);
      expect(models.length).toBeGreaterThanOrEqual(2);

      const defaultModel = getDefaultModelForProvider(provider.id);
      expect(defaultModel).toBeDefined();
      expect(isValidProviderModelPair(provider.id, defaultModel!.id)).toBe(
        true,
      );
      expect(defaultModel!.recommendedForNewWorkloads).toBe(true);
      expect(defaultModel!.pricing.status).toBe("verified");
      expect(["active", "preview"]).toContain(defaultModel!.availabilityStatus);
    }
  });

  it("ensures every registered model has an official source URL, verifiedAt date, and valid availability status", () => {
    const providers = new Set(getProviders().map((p) => p.id));
    const catalog = getAllCatalogModels();
    const seenIds = new Set<string>();
    const seenStatuses = new Set<string>();

    expect(catalog.length).toBeGreaterThan(0);

    for (const model of catalog) {
      expect(seenIds.has(model.id)).toBe(false);
      seenIds.add(model.id);
      seenStatuses.add(model.availabilityStatus);

      expect(providers.has(model.provider)).toBe(true);
      expect(model.docsUrl.startsWith("https://")).toBe(true);
      expect(model.pricing.pricingSourceUrl.startsWith("https://")).toBe(true);
      expect(model.pricing.verifiedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(model.pricing.currency).toBe("USD");
      expect(model.providerTierLabel.trim().length).toBeGreaterThan(0);
      expect(["active", "preview", "deprecated", "unavailable"]).toContain(
        model.availabilityStatus,
      );

      if (model.contextWindowTokens !== null) {
        expect(model.contextWindowTokens).toBeGreaterThan(0);
      }
    }

    expect(seenStatuses).toEqual(
      new Set(["active", "preview", "deprecated", "unavailable"]),
    );
  });

  it("enforces non-negative pricing values and represents missing prices as unavailable/null rather than zero", () => {
    const catalog = getAllCatalogModels();
    const verified = getVerifiedModels();

    expect(verified.length).toBeGreaterThan(0);

    for (const model of catalog) {
      if (model.pricing.status === "unavailable") {
        expect(model.pricing.note.trim().length).toBeGreaterThan(0);
        expect("inputPerMillionUsd" in model.pricing).toBe(false);
        expect("outputPerMillionUsd" in model.pricing).toBe(false);
        expect(model.recommendedForNewWorkloads).toBe(false);
      } else {
        const p = model.pricing;
        expect(p.inputPerMillionUsd).toBeGreaterThan(0);
        expect(p.outputPerMillionUsd).toBeGreaterThan(0);

        if (p.cachedInputPerMillionUsd !== null) {
          expect(p.cachedInputPerMillionUsd).toBeGreaterThan(0);
        }

        if (p.batchSupported) {
          expect(p.batchDiscountPercent).not.toBeNull();
          expect(p.batchDiscountPercent!).toBeGreaterThan(0);
          expect(p.batchDiscountPercent!).toBeLessThanOrEqual(100);
          expect(p.batchInputPerMillionUsd).not.toBeNull();
          expect(p.batchOutputPerMillionUsd).not.toBeNull();
          expect(p.batchInputPerMillionUsd!).toBeGreaterThanOrEqual(0);
          expect(p.batchOutputPerMillionUsd!).toBeGreaterThanOrEqual(0);
        } else {
          expect(p.batchDiscountPercent).toBeNull();
          expect(p.batchInputPerMillionUsd).toBeNull();
          expect(p.batchOutputPerMillionUsd).toBeNull();
        }
      }
    }
  });

  it("strictly excludes deprecated, unavailable, and unverified models from recommendations and cost comparisons", () => {
    const recommended = getRecommendedModels();
    const recommendedVerified = getRecommendedModelsWithVerifiedPricing();
    const recommendedIds = new Set(recommended.map((m) => m.id));

    expect(recommended).toEqual(recommendedVerified);

    for (const model of recommended) {
      expect(["active", "preview"]).toContain(model.availabilityStatus);
      expect(model.recommendedForNewWorkloads).toBe(true);
      expect(model.pricing.status).toBe("verified");
    }

    // Officially deprecated & unavailable models must never be recommended
    expect(getModelById("gpt-5.4-nano")?.availabilityStatus).toBe("deprecated");
    expect(getModelById("Qwen/Qwen3.5-397B-A17B")?.availabilityStatus).toBe(
      "deprecated",
    );
    expect(
      getModelById("meta-llama/Llama-4-Maverick-17B-128E-Instruct")
        ?.availabilityStatus,
    ).toBe("unavailable");
    expect(
      getModelById("meta-llama/Llama-4-Scout-17B-16E-Instruct")
        ?.availabilityStatus,
    ).toBe("unavailable");

    expect(recommendedIds.has("gpt-5.4-nano")).toBe(false);
    expect(recommendedIds.has("Qwen/Qwen3.5-397B-A17B")).toBe(false);
    expect(
      recommendedIds.has("meta-llama/Llama-4-Maverick-17B-128E-Instruct"),
    ).toBe(false);
    expect(
      recommendedIds.has("meta-llama/Llama-4-Scout-17B-16E-Instruct"),
    ).toBe(false);

    // Officially active & verified models remain eligible
    expect(recommendedIds.has("gpt-6-luna")).toBe(true);
    expect(recommendedIds.has("claude-opus-5-6")).toBe(true);
    expect(recommendedIds.has("claude-sonnet-5-6")).toBe(true);
    expect(recommendedIds.has("deepseek-v4-pro")).toBe(true);
    expect(recommendedIds.has("deepseek-flash")).toBe(true);
    expect(recommendedIds.has("Qwen/Qwen3.5-9B")).toBe(true);
    expect(recommendedIds.has("deepseek-ai/DeepSeek-V4.1-Flash")).toBe(true);
    expect(recommendedIds.has("deepseek-ai/DeepSeek-V4.1-Flash-1214")).toBe(
      true,
    );

    // Distinct Together AI Flash checkpoints must preserve separate rate cards
    const flashBase = getModelById("deepseek-ai/DeepSeek-V4.1-Flash");
    const flash1214 = getModelById("deepseek-ai/DeepSeek-V4.1-Flash-1214");
    expect(flashBase?.pricing.status).toBe("verified");
    expect(flash1214?.pricing.status).toBe("verified");
    if (
      flashBase?.pricing.status === "verified" &&
      flash1214?.pricing.status === "verified"
    ) {
      expect(flashBase.pricing.inputPerMillionUsd).toBe(0.3);
      expect(flash1214.pricing.inputPerMillionUsd).toBe(0.24);
      expect(flash1214.pricing.cachedInputPerMillionUsd).toBe(0.0048);
    }

    // Anthropic cache-write rates, Gemini intro schedule, DeepSeek time schedule, and OpenAI brackets
    const opus56 = getModelById("claude-opus-5-6");
    expect(
      opus56?.pricing.status === "verified" &&
        opus56.pricing.cacheWrite5mPerMillionUsd,
    ).toBe(5.0);
    expect(
      opus56?.pricing.status === "verified" &&
        opus56.pricing.cacheWrite1hPerMillionUsd,
    ).toBe(8.0);

    const haiku55 = getModelById("claude-haiku-5-5");
    expect(
      haiku55?.pricing.status === "verified" &&
        haiku55.pricing.longContextBracket?.thresholdInputTokens,
    ).toBe(100_000);

    const geminiFlash = getModelById("gemini-3.8-flash");
    expect(
      geminiFlash?.pricing.status === "verified" &&
        geminiFlash.pricing.introductoryPricing?.standardRateEffectiveDate,
    ).toBe("2027-01-01");

    const gpt6Luna = getModelById("gpt-6-luna");
    expect(gpt6Luna?.contextWindowTokens).toBe(1_050_000);
    expect(
      gpt6Luna?.pricing.status === "verified" &&
        gpt6Luna.pricing.longContextBracket?.thresholdInputTokens,
    ).toBe(272_000);

    // Cost engine topAlternatives must never include deprecated or unverified models
    const comparison = optimizeWorkloadCost({
      currentProvider: "anthropic",
      currentModelId: "claude-fable-5-2",
      monthlyRequests: 50_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 500,
      taskType: "coding",
      qualityRequirement: "cost-efficient",
      repeatedPrefixSharePercent: 0,
      batchEligibleSharePercent: 0,
    });

    for (const alt of comparison.topAlternatives) {
      expect(["active", "preview"]).toContain(alt.availabilityStatus);
      expect(alt.modelId).not.toBe("gpt-5.4-nano");
      expect(alt.modelId).not.toBe("Qwen/Qwen3.5-397B-A17B");
      expect(alt.modelId).not.toBe(
        "meta-llama/Llama-4-Maverick-17B-128E-Instruct",
      );
      expect(alt.modelId).not.toBe(
        "meta-llama/Llama-4-Scout-17B-16E-Instruct",
      );
    }
  });

  it("tracks current Anthropic 5.6 and active 5.5 models and excludes deprecated Mistral Medium", () => {
    const anthropicModels = getModelsByProvider("anthropic");
    expect(anthropicModels.map((m) => m.id)).toEqual([
      "claude-fable-5-2",
      "claude-opus-5-6",
      "claude-sonnet-5-6",
      "claude-haiku-5-5",
      "claude-opus-5-5",
      "claude-sonnet-5-5",
    ]);

    const mistralIds = getModelsByProvider("mistral").map((m) => m.id);
    expect(mistralIds).not.toContain("mistral-medium-latest");
  });

  it("validates provider/model relationships and rejects mismatches", () => {
    expect(isValidProviderModelPair("google_gemini", "gpt-5.4")).toBe(false);
    expect(isValidProviderModelPair("openai", "gpt-6-luna")).toBe(true);
    expect(isValidProviderModelPair("anthropic", "claude-opus-5-6")).toBe(true);
    expect(isValidProviderModelPair("anthropic", "claude-opus-5-5")).toBe(true);
    expect(isValidProviderModelPair("deepseek", "deepseek-v4-pro")).toBe(true);
    expect(isValidProviderModelPair("together_ai", "deepseek-flash")).toBe(
      false,
    );
    expect(
      isValidProviderModelPair(
        "together_ai",
        "deepseek-ai/DeepSeek-V4.1-Flash",
      ),
    ).toBe(true);
  });
});
