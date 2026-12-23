import { z } from "zod";
import { isValidProviderModelPair } from "@/lib/models/pricing-registry";
import type { WorkloadInput } from "@/types";

export const MIN_NATURAL_LANGUAGE_PROMPT_LENGTH = 10;
export const MAX_NATURAL_LANGUAGE_PROMPT_LENGTH = 4000;

export const providerIdSchema = z.enum([
  "openai",
  "anthropic",
  "google_gemini",
  "mistral",
  "deepseek",
  "together_ai",
]);

export const taskTypeSchema = z.enum([
  "chat",
  "coding",
  "summarization",
  "extraction",
  "classification",
  "other",
]);

export const qualityRequirementSchema = z.enum([
  "high",
  "balanced",
  "cost-efficient",
]);

export const workloadInputSchema = z
  .object({
    currentProvider: providerIdSchema,
    currentModelId: z
      .string()
      .trim()
      .min(1, "Select a model for the chosen provider"),
    monthlyRequests: z
      .number({ message: "Requests per month must be a valid number" })
      .int("Requests per month must be a whole number")
      .min(1, "Requests per month must be at least 1")
      .max(1_000_000_000, "Requests per month cannot exceed 1,000,000,000"),
    avgInputTokens: z
      .number({ message: "Average input tokens must be a valid number" })
      .int("Average input tokens must be a whole number")
      .min(1, "Average input tokens must be at least 1")
      .max(2_000_000, "Average input tokens cannot exceed 2,000,000"),
    avgOutputTokens: z
      .number({ message: "Average output tokens must be a valid number" })
      .int("Average output tokens must be a whole number")
      .min(0, "Average output tokens cannot be negative")
      .max(1_000_000, "Average output tokens cannot exceed 1,000,000"),
    taskType: taskTypeSchema,
    qualityRequirement: qualityRequirementSchema,
    repeatedPrefixSharePercent: z
      .number({ message: "Repeated-prefix share must be a valid number" })
      .min(0, "Repeated-prefix share must be between 0% and 100%")
      .max(100, "Repeated-prefix share must be between 0% and 100%"),
    batchEligibleSharePercent: z
      .number({ message: "Batch-eligible share must be a valid number" })
      .min(0, "Batch-eligible share must be between 0% and 100%")
      .max(100, "Batch-eligible share must be between 0% and 100%"),
  })
  .superRefine((data, ctx) => {
    if (!isValidProviderModelPair(data.currentProvider, data.currentModelId)) {
      ctx.addIssue({
        code: "custom",
        path: ["currentModelId"],
        message: "Selected model is not valid for the chosen provider.",
      });
    }
  });

export const naturalLanguageIntakeSchema = z.object({
  prompt: z
    .string()
    .trim()
    .min(
      MIN_NATURAL_LANGUAGE_PROMPT_LENGTH,
      `Describe your workload in at least ${MIN_NATURAL_LANGUAGE_PROMPT_LENGTH} characters.`,
    )
    .max(
      MAX_NATURAL_LANGUAGE_PROMPT_LENGTH,
      `Workload description cannot exceed ${MAX_NATURAL_LANGUAGE_PROMPT_LENGTH} characters.`,
    ),
});

export const fieldExtractionSourceSchema = z.enum([
  "explicit",
  "inferred",
  "missing",
]);

function makeExtractedFieldSchema<T extends z.ZodTypeAny>(valueSchema: T) {
  return z.object({
    value: valueSchema.nullable(),
    source: fieldExtractionSourceSchema,
    note: z.string().trim().max(300).optional(),
  });
}

export const rawLlmExtractionResponseSchema = z.object({
  fields: z.object({
    currentProvider: makeExtractedFieldSchema(providerIdSchema),
    currentModelId: makeExtractedFieldSchema(z.string().trim().min(1).max(160)),
    monthlyRequests: makeExtractedFieldSchema(
      z.number().int().min(1).max(1_000_000_000),
    ),
    avgInputTokens: makeExtractedFieldSchema(
      z.number().int().min(1).max(2_000_000),
    ),
    avgOutputTokens: makeExtractedFieldSchema(
      z.number().int().min(0).max(1_000_000),
    ),
    taskType: makeExtractedFieldSchema(taskTypeSchema),
    qualityRequirement: makeExtractedFieldSchema(qualityRequirementSchema),
    repeatedPrefixSharePercent: makeExtractedFieldSchema(
      z.number().min(0).max(100),
    ),
    batchEligibleSharePercent: makeExtractedFieldSchema(
      z.number().min(0).max(100),
    ),
  }),
  clarificationQuestions: z.array(z.string().trim().min(1).max(300)).max(6).default([]),
});

export type RawLlmExtractionResponse = z.infer<
  typeof rawLlmExtractionResponseSchema
>;
export type ValidatedWorkloadInput = z.infer<typeof workloadInputSchema>;
export type ValidatedNaturalLanguageIntake = z.infer<
  typeof naturalLanguageIntakeSchema
>;

export type WorkloadFieldName = keyof WorkloadInput;
export type WorkloadFieldErrors = Partial<Record<WorkloadFieldName, string>>;

export const DEFAULT_WORKLOAD_INPUT: WorkloadInput = {
  currentProvider: "openai",
  currentModelId: "gpt-5.4-mini",
  monthlyRequests: 10_000,
  avgInputTokens: 800,
  avgOutputTokens: 250,
  taskType: "chat",
  qualityRequirement: "balanced",
  repeatedPrefixSharePercent: 0,
  batchEligibleSharePercent: 0,
};

export function validateWorkloadInput(input: unknown):
  | { success: true; data: ValidatedWorkloadInput }
  | { success: false; fieldErrors: WorkloadFieldErrors } {
  const parsed = workloadInputSchema.safeParse(input);
  if (parsed.success) {
    return { success: true, data: parsed.data };
  }

  const fieldErrors: WorkloadFieldErrors = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0];
    if (typeof field === "string" && !(field in fieldErrors)) {
      fieldErrors[field as WorkloadFieldName] = issue.message;
    }
  }

  return { success: false, fieldErrors };
}
