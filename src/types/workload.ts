import type { ProviderId } from "./pricing";

export type TaskType =
  | "chat"
  | "coding"
  | "summarization"
  | "extraction"
  | "classification"
  | "other";

export type QualityRequirement = "high" | "balanced" | "cost-efficient";

export interface WorkloadInput {
  currentProvider: ProviderId;
  currentModelId: string;
  monthlyRequests: number;
  avgInputTokens: number;
  avgOutputTokens: number;
  taskType: TaskType;
  qualityRequirement: QualityRequirement;
  repeatedPrefixSharePercent: number;
  batchEligibleSharePercent: number;
}

export interface NaturalLanguageIntakeRequest {
  prompt: string;
}

export type FieldExtractionSource = "explicit" | "inferred" | "missing";

export interface ExtractedField<T> {
  value: T | null;
  source: FieldExtractionSource;
  note?: string;
}

export interface ExtractedWorkloadFields {
  currentProvider: ExtractedField<ProviderId>;
  currentModelId: ExtractedField<string>;
  monthlyRequests: ExtractedField<number>;
  avgInputTokens: ExtractedField<number>;
  avgOutputTokens: ExtractedField<number>;
  taskType: ExtractedField<TaskType>;
  qualityRequirement: ExtractedField<QualityRequirement>;
  repeatedPrefixSharePercent: ExtractedField<number>;
  batchEligibleSharePercent: ExtractedField<number>;
}

export type WorkloadFieldKey = keyof ExtractedWorkloadFields;

export interface WorkloadExtractionResult {
  fields: ExtractedWorkloadFields;
  missingFields: WorkloadFieldKey[];
  inferredFields: WorkloadFieldKey[];
  invalidFields: Partial<Record<WorkloadFieldKey, string>>;
  clarificationQuestions: string[];
  warnings: string[];
  modelUsed: string;
}
