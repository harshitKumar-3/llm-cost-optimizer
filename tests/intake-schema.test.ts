import { describe, expect, it } from "vitest";
import {
  DEFAULT_WORKLOAD_INPUT,
  naturalLanguageIntakeSchema,
  validateWorkloadInput,
  workloadInputSchema,
} from "@/lib/ai/intake-schema";

describe("workloadInputSchema", () => {
  it("accepts a valid workload payload across all required fields", () => {
    const result = workloadInputSchema.safeParse({
      currentProvider: "anthropic",
      currentModelId: "claude-sonnet-5-5",
      monthlyRequests: 25000,
      avgInputTokens: 1200,
      avgOutputTokens: 350,
      taskType: "coding",
      qualityRequirement: "high",
      repeatedPrefixSharePercent: 40,
      batchEligibleSharePercent: 15,
    });

    expect(result.success).toBe(true);
  });

  it("accepts DEFAULT_WORKLOAD_INPUT", () => {
    expect(workloadInputSchema.safeParse(DEFAULT_WORKLOAD_INPUT).success).toBe(
      true,
    );
  });

  it("rejects missing required fields and reports field-level errors", () => {
    const result = validateWorkloadInput({
      currentProvider: "openai",
      currentModelId: "",
      taskType: "chat",
      qualityRequirement: "balanced",
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.fieldErrors.currentModelId).toBeDefined();
      expect(result.fieldErrors.monthlyRequests).toBeDefined();
      expect(result.fieldErrors.avgInputTokens).toBeDefined();
      expect(result.fieldErrors.avgOutputTokens).toBeDefined();
      expect(result.fieldErrors.repeatedPrefixSharePercent).toBeDefined();
      expect(result.fieldErrors.batchEligibleSharePercent).toBeDefined();
    }
  });

  it("enforces numeric lower and upper boundaries and integer constraints", () => {
    const tooLow = validateWorkloadInput({
      ...DEFAULT_WORKLOAD_INPUT,
      monthlyRequests: 0,
      avgInputTokens: 0,
      avgOutputTokens: -1,
    });

    expect(tooLow.success).toBe(false);
    if (!tooLow.success) {
      expect(tooLow.fieldErrors.monthlyRequests).toBeDefined();
      expect(tooLow.fieldErrors.avgInputTokens).toBeDefined();
      expect(tooLow.fieldErrors.avgOutputTokens).toBeDefined();
    }

    const nonInteger = validateWorkloadInput({
      ...DEFAULT_WORKLOAD_INPUT,
      monthlyRequests: 10.5,
      avgInputTokens: 100.25,
      avgOutputTokens: 50.5,
    });

    expect(nonInteger.success).toBe(false);
    if (!nonInteger.success) {
      expect(nonInteger.fieldErrors.monthlyRequests).toBeDefined();
      expect(nonInteger.fieldErrors.avgInputTokens).toBeDefined();
      expect(nonInteger.fieldErrors.avgOutputTokens).toBeDefined();
    }

    const zeroOutputAllowed = workloadInputSchema.safeParse({
      ...DEFAULT_WORKLOAD_INPUT,
      avgOutputTokens: 0,
    });
    expect(zeroOutputAllowed.success).toBe(true);

    const tooHigh = validateWorkloadInput({
      ...DEFAULT_WORKLOAD_INPUT,
      monthlyRequests: 1_000_000_001,
      avgInputTokens: 2_000_001,
      avgOutputTokens: 1_000_001,
    });

    expect(tooHigh.success).toBe(false);
    if (!tooHigh.success) {
      expect(tooHigh.fieldErrors.monthlyRequests).toBeDefined();
      expect(tooHigh.fieldErrors.avgInputTokens).toBeDefined();
      expect(tooHigh.fieldErrors.avgOutputTokens).toBeDefined();
    }
  });

  it("enforces 0-100 percentage constraints for repeated-prefix and batch shares", () => {
    const belowZero = validateWorkloadInput({
      ...DEFAULT_WORKLOAD_INPUT,
      repeatedPrefixSharePercent: -1,
      batchEligibleSharePercent: -0.5,
    });

    expect(belowZero.success).toBe(false);
    if (!belowZero.success) {
      expect(belowZero.fieldErrors.repeatedPrefixSharePercent).toBeDefined();
      expect(belowZero.fieldErrors.batchEligibleSharePercent).toBeDefined();
    }

    const aboveHundred = validateWorkloadInput({
      ...DEFAULT_WORKLOAD_INPUT,
      repeatedPrefixSharePercent: 101,
      batchEligibleSharePercent: 100.1,
    });

    expect(aboveHundred.success).toBe(false);
    if (!aboveHundred.success) {
      expect(aboveHundred.fieldErrors.repeatedPrefixSharePercent).toBeDefined();
      expect(aboveHundred.fieldErrors.batchEligibleSharePercent).toBeDefined();
    }

    const boundaryValid = workloadInputSchema.safeParse({
      ...DEFAULT_WORKLOAD_INPUT,
      repeatedPrefixSharePercent: 100,
      batchEligibleSharePercent: 100,
    });
    expect(boundaryValid.success).toBe(true);
  });

  it("rejects invalid provider and model combinations", () => {
    const mismatched = validateWorkloadInput({
      ...DEFAULT_WORKLOAD_INPUT,
      currentProvider: "openai",
      currentModelId: "claude-opus-5-5",
    });

    expect(mismatched.success).toBe(false);
    if (!mismatched.success) {
      expect(mismatched.fieldErrors.currentModelId).toMatch(
        /not valid for the chosen provider/i,
      );
    }

    const nonexistentModel = validateWorkloadInput({
      ...DEFAULT_WORKLOAD_INPUT,
      currentProvider: "mistral",
      currentModelId: "non-existent-model",
    });

    expect(nonexistentModel.success).toBe(false);
    if (!nonexistentModel.success) {
      expect(nonexistentModel.fieldErrors.currentModelId).toBeDefined();
    }
  });
});

describe("naturalLanguageIntakeSchema", () => {
  it("requires a descriptive prompt of at least 10 characters", () => {
    expect(
      naturalLanguageIntakeSchema.safeParse({ prompt: "short" }).success,
    ).toBe(false);
    expect(
      naturalLanguageIntakeSchema.safeParse({
        prompt: "Summarize 20k legal PDFs per month with low latency.",
      }).success,
    ).toBe(true);
  });
});
