import { ApiError, GoogleGenAI } from "@google/genai";
import {
  buildIntakeSystemPrompt,
  buildIntakeUserPrompt,
} from "@/lib/ai/intake-prompts";
import {
  naturalLanguageIntakeSchema,
  rawLlmExtractionResponseSchema,
  workloadInputSchema,
  type RawLlmExtractionResponse,
} from "@/lib/ai/intake-schema";
import { getGeminiIntakeConfig, type GeminiIntakeConfig } from "@/lib/env";
import {
  getModelById,
  isValidProviderModelPair,
} from "@/lib/models/pricing-registry";
import type { AiCallAttemptUsage } from "@/lib/db/ai-usage-repository";
import type {
  ExtractedField,
  ExtractedWorkloadFields,
  NaturalLanguageIntakeRequest,
  WorkloadExtractionResult,
  WorkloadFieldKey,
} from "@/types";

export type AiIntakeErrorCode =
  | "MISSING_API_KEY"
  | "INVALID_INPUT"
  | "TIMEOUT"
  | "RATE_LIMITED"
  | "SERVICE_UNAVAILABLE"
  | "PROVIDER_AUTH_ERROR"
  | "PROVIDER_ERROR"
  | "INVALID_LLM_JSON"
  | "INVALID_LLM_SCHEMA";

export type IntakeServiceResponse =
  | {
      ok: true;
      extraction: WorkloadExtractionResult;
      usage?: {
        attempts: AiCallAttemptUsage[];
      };
    }
  | {
      ok: false;
      code: AiIntakeErrorCode;
      httpStatus: number;
      message: string;
      retryAfterSeconds?: number;
    };

export interface GeminiUsageMetadata {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  thoughtsTokenCount?: number;
  cachedContentTokenCount?: number;
}

export interface GeminiGenerateClient {
  generateContent(params: {
    model: string;
    contents: string;
    config?: {
      systemInstruction?: string;
      temperature?: number;
      responseMimeType?: string;
      abortSignal?: AbortSignal;
      httpOptions?: { timeout?: number };
    };
  }): Promise<{
    text?: string | undefined;
    usageMetadata?: GeminiUsageMetadata;
  }>;
}

export interface IntakeLogger {
  info?: (message: string, meta: Record<string, unknown>) => void;
  error: (message: string, meta: Record<string, unknown>) => void;
}

export interface IntakeServiceDependencies {
  config?: GeminiIntakeConfig | null;
  clientFactory?: (apiKey: string) => GeminiGenerateClient;
  logger?: IntakeLogger;
}

const DEFAULT_LOGGER: Required<IntakeLogger> = {
  info: (message, meta) => {
    console.info(message, meta);
  },
  error: (message, meta) => {
    console.error(message, meta);
  },
};

const ALL_WORKLOAD_FIELDS: readonly WorkloadFieldKey[] = [
  "currentProvider",
  "currentModelId",
  "monthlyRequests",
  "avgInputTokens",
  "avgOutputTokens",
  "taskType",
  "qualityRequirement",
  "repeatedPrefixSharePercent",
  "batchEligibleSharePercent",
];

const FIELD_LABELS: Record<WorkloadFieldKey, string> = {
  currentProvider: "Current provider",
  currentModelId: "Current model",
  monthlyRequests: "Monthly requests",
  avgInputTokens: "Average input tokens per request",
  avgOutputTokens: "Average output tokens per request",
  taskType: "Task type",
  qualityRequirement: "Quality requirement",
  repeatedPrefixSharePercent: "Repeated-prefix share (%)",
  batchEligibleSharePercent: "Batch-eligible share (%)",
};

function normalizeField<T>(field: ExtractedField<T>): ExtractedField<T> {
  if (field.value === null || field.source === "missing") {
    return {
      value: null,
      source: "missing",
      ...(field.note ? { note: field.note } : {}),
    };
  }
  return field;
}

function stripJsonCodeFences(rawContent: string): string {
  const trimmed = rawContent.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenceMatch?.[1] ? fenceMatch[1].trim() : trimmed;
}

function sanitizeSecretText(text: string, apiKey: string): string {
  let sanitized = text;
  if (apiKey) {
    sanitized = sanitized.split(apiKey).join("[REDACTED]");
  }
  sanitized = sanitized.replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]");
  sanitized = sanitized.replace(
    /x-goog-api-key\s*[:=]\s*[A-Za-z0-9._-]+/gi,
    "x-goog-api-key=[REDACTED]",
  );
  sanitized = sanitized.replace(/AIza[0-9A-Za-z_-]{20,}/g, "[REDACTED_KEY]");
  return sanitized;
}

function sanitizeDetailValue(value: unknown, apiKey: string): unknown {
  if (typeof value === "string") {
    return sanitizeSecretText(value, apiKey);
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeDetailValue(item, apiKey));
  }
  if (typeof value === "object" && value !== null) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (/api[_-]?key|authorization|token|secret/i.test(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = sanitizeDetailValue(v, apiKey);
      }
    }
    return out;
  }
  return value;
}

function parseRetryAfterHeaderValue(rawHeader: string): number | undefined {
  const trimmed = rawHeader.trim();
  if (!trimmed) {
    return undefined;
  }
  const asSeconds = Number(trimmed);
  if (Number.isFinite(asSeconds) && asSeconds > 0) {
    return Math.ceil(asSeconds);
  }
  const parsedDateMs = Date.parse(trimmed);
  if (Number.isFinite(parsedDateMs)) {
    const deltaSeconds = Math.ceil((parsedDateMs - Date.now()) / 1000);
    return deltaSeconds > 0 ? deltaSeconds : undefined;
  }
  return undefined;
}

function parseRetryDelayText(rawDelay: string): number | undefined {
  const match = rawDelay.trim().match(/^(\d+(?:\.\d+)?)s$/i);
  if (!match?.[1]) {
    return undefined;
  }
  const seconds = Number(match[1]);
  return Number.isFinite(seconds) && seconds > 0
    ? Math.ceil(seconds)
    : undefined;
}

interface ParsedUpstreamGeminiError {
  upstreamStatus: number | null;
  upstreamGrpcStatus: string | null;
  upstreamMessage: string;
  upstreamDetails: unknown;
  retryAfterSeconds: number | undefined;
}

function parseUpstreamGeminiError(
  error: unknown,
  apiKey: string,
): ParsedUpstreamGeminiError {
  let upstreamStatus: number | null = null;
  if (error instanceof ApiError) {
    upstreamStatus = error.status;
  } else if (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    typeof error.status === "number"
  ) {
    upstreamStatus = error.status;
  }

  const rawMessage = error instanceof Error ? error.message : String(error ?? "");
  let upstreamGrpcStatus: string | null = null;
  let upstreamMessage = rawMessage;
  let upstreamDetails: unknown = undefined;
  let retryAfterSeconds: number | undefined = undefined;

  if (
    typeof error === "object" &&
    error !== null &&
    "headers" in error &&
    error.headers &&
    typeof (error.headers as { get?: unknown }).get === "function"
  ) {
    const retryHeader = (
      error.headers as { get: (name: string) => string | null }
    ).get("retry-after");
    if (retryHeader) {
      retryAfterSeconds = parseRetryAfterHeaderValue(retryHeader);
    }
  }

  if (
    retryAfterSeconds === undefined &&
    typeof error === "object" &&
    error !== null &&
    "retryAfterSeconds" in error &&
    typeof error.retryAfterSeconds === "number" &&
    Number.isFinite(error.retryAfterSeconds) &&
    error.retryAfterSeconds > 0
  ) {
    retryAfterSeconds = Math.ceil(error.retryAfterSeconds);
  }

  const jsonStart = rawMessage.indexOf("{");
  if (jsonStart !== -1) {
    try {
      const parsedBody = JSON.parse(rawMessage.slice(jsonStart)) as {
        error?: {
          code?: unknown;
          message?: unknown;
          status?: unknown;
          details?: unknown;
        };
      };
      const inner = parsedBody?.error;
      if (inner && typeof inner === "object") {
        if (upstreamStatus === null && typeof inner.code === "number") {
          upstreamStatus = inner.code;
        }
        if (typeof inner.status === "string") {
          upstreamGrpcStatus = inner.status;
        }
        if (typeof inner.message === "string" && inner.message.trim()) {
          upstreamMessage = inner.message;
        }
        if (inner.details !== undefined) {
          upstreamDetails = sanitizeDetailValue(inner.details, apiKey);
          if (retryAfterSeconds === undefined && Array.isArray(inner.details)) {
            for (const detail of inner.details) {
              if (
                typeof detail === "object" &&
                detail !== null &&
                "retryDelay" in detail &&
                typeof detail.retryDelay === "string"
              ) {
                retryAfterSeconds = parseRetryDelayText(detail.retryDelay);
                if (retryAfterSeconds !== undefined) {
                  break;
                }
              }
            }
          }
        }
      }
    } catch {
      // Keep raw message if body is not JSON
    }
  }

  if (retryAfterSeconds === undefined) {
    const retryMatch = upstreamMessage.match(
      /retry\s+(?:in|after)\s+(\d+(?:\.\d+)?)\s*s/i,
    );
    if (retryMatch?.[1]) {
      const parsed = Number(retryMatch[1]);
      if (Number.isFinite(parsed) && parsed > 0) {
        retryAfterSeconds = Math.ceil(parsed);
      }
    }
  }

  return {
    upstreamStatus,
    upstreamGrpcStatus,
    upstreamMessage: sanitizeSecretText(upstreamMessage, apiKey),
    upstreamDetails,
    retryAfterSeconds,
  };
}

type FailureResponse = Extract<IntakeServiceResponse, { ok: false }>;

function classifyGeminiFailure(
  error: unknown,
  parsed: ParsedUpstreamGeminiError,
  timeoutMs: number,
): FailureResponse {
  if (
    (error instanceof Error && error.name === "AbortError") ||
    parsed.upstreamGrpcStatus === "DEADLINE_EXCEEDED" ||
    /aborted|timed out|timeout/i.test(parsed.upstreamMessage)
  ) {
    return {
      ok: false,
      code: "TIMEOUT",
      httpStatus: 504,
      message: `Gemini API request timed out after ${timeoutMs}ms. Please wait a moment and try again, or continue using the manual workload form.`,
    };
  }

  if (
    parsed.upstreamStatus === 429 ||
    parsed.upstreamGrpcStatus === "RESOURCE_EXHAUSTED" ||
    /RESOURCE_EXHAUSTED|quota|rate.?limit/i.test(parsed.upstreamMessage)
  ) {
    const waitNote = parsed.retryAfterSeconds
      ? ` Wait about ${parsed.retryAfterSeconds}s before retrying.`
      : " Please wait a moment before retrying.";
    return {
      ok: false,
      code: "RATE_LIMITED",
      httpStatus: 429,
      ...(parsed.retryAfterSeconds !== undefined
        ? { retryAfterSeconds: parsed.retryAfterSeconds }
        : {}),
      message: `Gemini API rate limit or quota reached (HTTP 429).${waitNote} You can also continue using the manual workload form.`,
    };
  }

  if (
    parsed.upstreamStatus === 503 ||
    parsed.upstreamGrpcStatus === "UNAVAILABLE" ||
    /service unavailable|overloaded/i.test(parsed.upstreamMessage)
  ) {
    const waitNote = parsed.retryAfterSeconds
      ? ` Suggested wait: ~${parsed.retryAfterSeconds}s before retrying.`
      : " Please wait a few seconds before trying again.";
    return {
      ok: false,
      code: "SERVICE_UNAVAILABLE",
      httpStatus: 503,
      ...(parsed.retryAfterSeconds !== undefined
        ? { retryAfterSeconds: parsed.retryAfterSeconds }
        : {}),
      message: `Gemini service is temporarily unavailable (HTTP 503).${waitNote} Your API key and manual workload form remain unaffected.`,
    };
  }

  if (
    parsed.upstreamStatus === 401 ||
    parsed.upstreamStatus === 403 ||
    parsed.upstreamGrpcStatus === "PERMISSION_DENIED" ||
    parsed.upstreamGrpcStatus === "UNAUTHENTICATED" ||
    /API_KEY_INVALID|permission/i.test(parsed.upstreamMessage)
  ) {
    return {
      ok: false,
      code: "PROVIDER_AUTH_ERROR",
      httpStatus: 502,
      message: `Gemini Developer API authentication or permission error (HTTP ${parsed.upstreamStatus ?? 403}). Verify GEMINI_API_KEY configuration, or use the manual workload form.`,
    };
  }

  return {
    ok: false,
    code: "PROVIDER_ERROR",
    httpStatus: 502,
    message: parsed.upstreamStatus
      ? `Gemini Developer API returned HTTP ${parsed.upstreamStatus}. Please wait and try again, or continue using the manual workload form.`
      : "Unable to reach the Gemini Developer API. You can continue using the manual workload form.",
  };
}

function isEligibleForFallback(parsed: ParsedUpstreamGeminiError): boolean {
  // Fallback strictly and exclusively on HTTP 503 UNAVAILABLE (never on 400, 401, 403, 429, or timeouts).
  return (
    parsed.upstreamStatus === 503 ||
    parsed.upstreamGrpcStatus === "UNAVAILABLE"
  );
}

async function callGeminiModelOnce(
  client: GeminiGenerateClient,
  model: string,
  userPrompt: string,
  systemInstruction: string,
  timeoutMs: number,
): Promise<
  | {
      ok: true;
      rawText: string | undefined;
      attemptUsage: AiCallAttemptUsage | null;
    }
  | { ok: false; error: unknown }
> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await client.generateContent({
      model,
      contents: userPrompt,
      config: {
        systemInstruction,
        temperature: 0,
        responseMimeType: "application/json",
        abortSignal: controller.signal,
        httpOptions: { timeout: timeoutMs },
      },
    });
    const meta = response.usageMetadata;
    const attemptUsage: AiCallAttemptUsage | null = meta
      ? {
          modelId: model,
          inputTokens: meta.promptTokenCount ?? 0,
          outputTokens:
            (meta.candidatesTokenCount ?? 0) + (meta.thoughtsTokenCount ?? 0),
          cachedTokens: meta.cachedContentTokenCount ?? 0,
        }
      : null;
    return { ok: true, rawText: response.text, attemptUsage };
  } catch (error) {
    return { ok: false, error };
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Validates and reconciles raw LLM extraction output against Zod constraints
 * and the official model registry, marking missing, inferred, and invalid fields.
 */
export function reconcileExtractedWorkload(
  raw: RawLlmExtractionResponse,
  modelUsed: string,
): WorkloadExtractionResult {
  const fields: ExtractedWorkloadFields = {
    currentProvider: normalizeField(raw.fields.currentProvider),
    currentModelId: normalizeField(raw.fields.currentModelId),
    monthlyRequests: normalizeField(raw.fields.monthlyRequests),
    avgInputTokens: normalizeField(raw.fields.avgInputTokens),
    avgOutputTokens: normalizeField(raw.fields.avgOutputTokens),
    taskType: normalizeField(raw.fields.taskType),
    qualityRequirement: normalizeField(raw.fields.qualityRequirement),
    repeatedPrefixSharePercent: normalizeField(
      raw.fields.repeatedPrefixSharePercent,
    ),
    batchEligibleSharePercent: normalizeField(
      raw.fields.batchEligibleSharePercent,
    ),
  };

  const invalidFields: Partial<Record<WorkloadFieldKey, string>> = {};
  const warnings: string[] = [];
  const clarificationQuestions = [...raw.clarificationQuestions];

  if (fields.currentModelId.value !== null) {
    const rawModelId = fields.currentModelId.value;
    const knownModel = getModelById(rawModelId);

    if (!knownModel) {
      invalidFields.currentModelId = `Model "${rawModelId}" is not in the verified model catalog. Please select a verified model.`;
      warnings.push(
        `Unrecognized model "${rawModelId}" was not applied; select a supported model manually.`,
      );
      fields.currentModelId = {
        value: null,
        source: "missing",
        note: `Unrecognized model name: ${rawModelId}`,
      };
    } else if (fields.currentProvider.value === null) {
      fields.currentProvider = {
        value: knownModel.provider,
        source: "inferred",
        note: `Inferred from verified model ${knownModel.id}.`,
      };
    } else if (
      !isValidProviderModelPair(fields.currentProvider.value, knownModel.id)
    ) {
      invalidFields.currentModelId = `Model "${knownModel.id}" does not belong to provider "${fields.currentProvider.value}".`;
      warnings.push(
        `Provider/model mismatch (${fields.currentProvider.value} + ${knownModel.id}) was cleared for review.`,
      );
      fields.currentModelId = {
        value: null,
        source: "missing",
        note: `Mismatch with provider ${fields.currentProvider.value}`,
      };
    }
  }

  const allPresent = ALL_WORKLOAD_FIELDS.every(
    (key) => fields[key].value !== null,
  );
  if (allPresent) {
    const fullCheck = workloadInputSchema.safeParse({
      currentProvider: fields.currentProvider.value,
      currentModelId: fields.currentModelId.value,
      monthlyRequests: fields.monthlyRequests.value,
      avgInputTokens: fields.avgInputTokens.value,
      avgOutputTokens: fields.avgOutputTokens.value,
      taskType: fields.taskType.value,
      qualityRequirement: fields.qualityRequirement.value,
      repeatedPrefixSharePercent: fields.repeatedPrefixSharePercent.value,
      batchEligibleSharePercent: fields.batchEligibleSharePercent.value,
    });

    if (!fullCheck.success) {
      for (const issue of fullCheck.error.issues) {
        const field = issue.path[0];
        if (typeof field === "string" && !(field in invalidFields)) {
          invalidFields[field as WorkloadFieldKey] = issue.message;
        }
      }
    }
  }

  const missingFields: WorkloadFieldKey[] = [];
  const inferredFields: WorkloadFieldKey[] = [];

  for (const key of ALL_WORKLOAD_FIELDS) {
    const entry = fields[key];
    if (entry.source === "missing" || entry.value === null) {
      missingFields.push(key);
    } else if (entry.source === "inferred") {
      inferredFields.push(key);
    }
  }

  if (missingFields.length > 0 && clarificationQuestions.length === 0) {
    const labels = missingFields.map((key) => FIELD_LABELS[key]).join(", ");
    clarificationQuestions.push(
      `Please specify or confirm the missing parameters: ${labels}.`,
    );
  }

  return {
    fields,
    missingFields,
    inferredFields,
    invalidFields,
    clarificationQuestions,
    warnings,
    modelUsed,
  };
}

/**
 * Server-side AI workload extraction using Google's official @google/genai SDK
 * and Gemini Developer API. Performs at most one fallback attempt to
 * GEMINI_FALLBACK_MODEL exclusively on HTTP 503 UNAVAILABLE.
 */
export async function extractWorkloadFromPrompt(
  request: NaturalLanguageIntakeRequest,
  deps?: IntakeServiceDependencies,
): Promise<IntakeServiceResponse> {
  const inputValidation = naturalLanguageIntakeSchema.safeParse(request);
  if (!inputValidation.success) {
    return {
      ok: false,
      code: "INVALID_INPUT",
      httpStatus: 400,
      message:
        inputValidation.error.issues[0]?.message ??
        "Workload description failed validation.",
    };
  }

  const config =
    deps && "config" in deps ? (deps.config ?? null) : getGeminiIntakeConfig();
  if (!config) {
    return {
      ok: false,
      code: "MISSING_API_KEY",
      httpStatus: 503,
      message:
        "AI workload intake is not configured on the server (GEMINI_API_KEY is missing). Configure a free-tier Gemini Developer API key or continue using the manual workload form.",
    };
  }

  const logInfo = deps?.logger?.info ?? DEFAULT_LOGGER.info;
  const logError = deps?.logger?.error ?? DEFAULT_LOGGER.error;
  const client = deps?.clientFactory
    ? deps.clientFactory(config.apiKey)
    : new GoogleGenAI({ apiKey: config.apiKey }).models;

  const systemInstruction = buildIntakeSystemPrompt();
  const userPrompt = buildIntakeUserPrompt(inputValidation.data.prompt);

  let handledByModel = config.model;
  let fallbackAttempted = false;
  let rawText: string | undefined;
  const attempts: AiCallAttemptUsage[] = [];

  const primaryCall = await callGeminiModelOnce(
    client,
    config.model,
    userPrompt,
    systemInstruction,
    config.timeoutMs,
  );

  if (primaryCall.ok) {
    rawText = primaryCall.rawText;
    if (primaryCall.attemptUsage) {
      attempts.push(primaryCall.attemptUsage);
    }
  } else {
    const primaryParsed = parseUpstreamGeminiError(
      primaryCall.error,
      config.apiKey,
    );

    logError("[ai-intake] Gemini API request failed", {
      attempt: "primary",
      handledByModel: config.model,
      fallbackConfigured: Boolean(config.fallbackModel),
      fallbackWillAttempt:
        Boolean(config.fallbackModel) && isEligibleForFallback(primaryParsed),
      upstreamStatus: primaryParsed.upstreamStatus,
      upstreamGrpcStatus: primaryParsed.upstreamGrpcStatus,
      upstreamMessage: primaryParsed.upstreamMessage,
      upstreamDetails: primaryParsed.upstreamDetails ?? null,
      retryAfterSeconds: primaryParsed.retryAfterSeconds ?? null,
      errorName:
        primaryCall.error instanceof Error
          ? primaryCall.error.name
          : typeof primaryCall.error,
    });

    if (!config.fallbackModel || !isEligibleForFallback(primaryParsed)) {
      return classifyGeminiFailure(
        primaryCall.error,
        primaryParsed,
        config.timeoutMs,
      );
    }

    // One-time fallback strictly on HTTP 503 UNAVAILABLE
    fallbackAttempted = true;
    handledByModel = config.fallbackModel;

    const fallbackCall = await callGeminiModelOnce(
      client,
      config.fallbackModel,
      userPrompt,
      systemInstruction,
      config.timeoutMs,
    );

    if (!fallbackCall.ok) {
      const fallbackParsed = parseUpstreamGeminiError(
        fallbackCall.error,
        config.apiKey,
      );

      logError("[ai-intake] Gemini API fallback request failed", {
        attempt: "fallback",
        primaryModel: config.model,
        handledByModel: config.fallbackModel,
        upstreamStatus: fallbackParsed.upstreamStatus,
        upstreamGrpcStatus: fallbackParsed.upstreamGrpcStatus,
        upstreamMessage: fallbackParsed.upstreamMessage,
        upstreamDetails: fallbackParsed.upstreamDetails ?? null,
        retryAfterSeconds: fallbackParsed.retryAfterSeconds ?? null,
        errorName:
          fallbackCall.error instanceof Error
            ? fallbackCall.error.name
            : typeof fallbackCall.error,
      });

      return classifyGeminiFailure(
        fallbackCall.error,
        fallbackParsed,
        config.timeoutMs,
      );
    }

    rawText = fallbackCall.rawText;
    if (fallbackCall.attemptUsage) {
      attempts.push(fallbackCall.attemptUsage);
    }
  }

  if (!rawText || !rawText.trim()) {
    logError("[ai-intake] Gemini returned empty content", {
      handledByModel,
      fallbackAttempted,
    });
    return {
      ok: false,
      code: "INVALID_LLM_JSON",
      httpStatus: 502,
      message:
        "Gemini Developer API response did not include extracted JSON content.",
    };
  }

  let parsedExtraction: unknown;
  try {
    parsedExtraction = JSON.parse(stripJsonCodeFences(rawText));
  } catch {
    logError("[ai-intake] Gemini returned malformed JSON", {
      handledByModel,
      fallbackAttempted,
    });
    return {
      ok: false,
      code: "INVALID_LLM_JSON",
      httpStatus: 502,
      message:
        "Gemini returned malformed JSON. Please retry or use the manual workload form.",
    };
  }

  const schemaCheck = rawLlmExtractionResponseSchema.safeParse(parsedExtraction);
  if (!schemaCheck.success) {
    logError("[ai-intake] Gemini response failed extraction schema", {
      handledByModel,
      fallbackAttempted,
    });
    return {
      ok: false,
      code: "INVALID_LLM_SCHEMA",
      httpStatus: 502,
      message:
        "Gemini output did not match the required workload extraction schema. Please retry or enter values manually.",
    };
  }

  logInfo("[ai-intake] Gemini extraction completed", {
    handledByModel,
    attempt: fallbackAttempted ? "fallback" : "primary",
    fallbackAttempted,
    ...(fallbackAttempted ? { primaryModel: config.model } : {}),
  });

  const extraction = reconcileExtractedWorkload(
    schemaCheck.data,
    handledByModel,
  );
  return {
    ok: true,
    extraction,
    usage: {
      attempts,
    },
  };
}
