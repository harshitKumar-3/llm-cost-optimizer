import { ApiError } from "@google/genai";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { NaturalLanguageIntake } from "@/components/workload/natural-language-intake";
import { WorkloadIntakePanel } from "@/components/workload/workload-intake-panel";
import {
  DEFAULT_WORKLOAD_INPUT,
  MAX_NATURAL_LANGUAGE_PROMPT_LENGTH,
} from "@/lib/ai/intake-schema";
import {
  extractWorkloadFromPrompt,
  type GeminiGenerateClient,
} from "@/lib/ai/intake-service";
import type { GeminiIntakeConfig } from "@/lib/env";

const MOCK_GEMINI_CONFIG: GeminiIntakeConfig = {
  apiKey: "AIzaSy-test-mock-key-never-used-live",
  model: "gemini-3.5-flash-lite",
  fallbackModel: "gemini-3.1-flash-lite",
  timeoutMs: 5_000,
};

const FAST_SLEEP = async () => {};

function makeMockLogger() {
  const info = vi.fn(
    (_message: string, _meta: Record<string, unknown>) => {},
  );
  const error = vi.fn(
    (_message: string, _meta: Record<string, unknown>) => {},
  );
  return { info, error };
}
function makeMockClientFactory(
  generateImpl: GeminiGenerateClient["generateContent"],
) {
  const generateContent = vi.fn(generateImpl);
  return {
    generateContent,
    clientFactory: () => ({ generateContent }),
  };
}

describe("AI plain-English workload intake (Gemini Developer API)", () => {
  it("1. extracts valid structured fields via @google/genai and tracks explicit vs inferred provenance", async () => {
    const geminiPayload = {
      fields: {
        currentProvider: {
          value: "openai",
          source: "inferred",
          note: "Inferred from GPT-5.4.",
        },
        currentModelId: { value: "gpt-5.4", source: "explicit" },
        monthlyRequests: { value: 200_000, source: "explicit" },
        avgInputTokens: { value: 1_500, source: "explicit" },
        avgOutputTokens: { value: 300, source: "explicit" },
        taskType: {
          value: "chat",
          source: "inferred",
          note: "Inferred from customer-support requests.",
        },
        qualityRequirement: { value: "balanced", source: "explicit" },
        repeatedPrefixSharePercent: { value: 40, source: "explicit" },
        batchEligibleSharePercent: { value: 20, source: "explicit" },
      },
      clarificationQuestions: [],
    };

    const logger = makeMockLogger();
    const { generateContent, clientFactory } = makeMockClientFactory(async () => ({
      text: JSON.stringify(geminiPayload),
    }));

    const result = await extractWorkloadFromPrompt(
      {
        prompt:
          "I run 200,000 customer-support requests monthly using GPT-5.4. Each request has around 1,500 input tokens and 300 output tokens. Quality should be balanced. Around 40% of prompts repeat the same prefix and 20% can be processed in batches.",
      },
      { config: MOCK_GEMINI_CONFIG, clientFactory, logger },
    );

    expect(generateContent).toHaveBeenCalledTimes(1);
    expect(generateContent).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "gemini-3.5-flash-lite",
        config: expect.objectContaining({
          responseMimeType: "application/json",
          temperature: 0,
        }),
      }),
    );
    expect(logger.info).toHaveBeenCalledWith(
      "[ai-intake] Gemini extraction completed",
      expect.objectContaining({
        handledByModel: "gemini-3.5-flash-lite",
        attempt: "primary",
        fallbackAttempted: false,
      }),
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.extraction.missingFields).toEqual([]);
      expect(result.extraction.inferredFields).toEqual([
        "currentProvider",
        "taskType",
      ]);
      expect(result.extraction.invalidFields).toEqual({});
      expect(result.extraction.fields.monthlyRequests.value).toBe(200_000);
      expect(result.extraction.fields.currentModelId.value).toBe("gpt-5.4");
      expect(result.extraction.modelUsed).toBe("gemini-3.5-flash-lite");
    }
  });

  it("2. preserves missing fields as null with clarification questions instead of inventing defaults", async () => {
    const geminiPayload = {
      fields: {
        currentProvider: { value: null, source: "missing" },
        currentModelId: { value: "claude-sonnet-5-6", source: "explicit" },
        monthlyRequests: { value: 45_000, source: "explicit" },
        avgInputTokens: { value: null, source: "missing" },
        avgOutputTokens: { value: null, source: "missing" },
        taskType: { value: "extraction", source: "explicit" },
        qualityRequirement: { value: "high", source: "explicit" },
        repeatedPrefixSharePercent: { value: null, source: "missing" },
        batchEligibleSharePercent: { value: 80, source: "explicit" },
      },
      clarificationQuestions: [
        "How many input and output tokens does each PDF extraction request average?",
      ],
    };

    const { clientFactory } = makeMockClientFactory(async () => ({
      text: JSON.stringify(geminiPayload),
    }));

    const result = await extractWorkloadFromPrompt(
      {
        prompt:
          "We process 45,000 PDFs a month for data extraction using Claude Sonnet 5.6 with high quality and 80% batch eligibility.",
      },
      { config: MOCK_GEMINI_CONFIG, clientFactory },
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.extraction.fields.currentProvider).toMatchObject({
        value: "anthropic",
        source: "inferred",
      });
      expect(result.extraction.inferredFields).toContain("currentProvider");
      expect(result.extraction.fields.avgInputTokens.value).toBeNull();
      expect(result.extraction.fields.avgOutputTokens.value).toBeNull();
      expect(result.extraction.missingFields).toEqual([
        "avgInputTokens",
        "avgOutputTokens",
        "repeatedPrefixSharePercent",
      ]);
      expect(result.extraction.clarificationQuestions.length).toBeGreaterThan(
        0,
      );
    }
  });

  it("3. rejects invalid JSON returned by Gemini without crashing", async () => {
    const { clientFactory } = makeMockClientFactory(async () => ({
      text: "not valid json {{{",
    }));

    const result = await extractWorkloadFromPrompt(
      { prompt: "I run 10,000 chat requests per month using GPT-5.4 mini." },
      { config: MOCK_GEMINI_CONFIG, clientFactory },
    );

    expect(result).toMatchObject({
      ok: false,
      code: "INVALID_LLM_JSON",
      httpStatus: 502,
    });
  });

  it("4. rejects schema-invalid Gemini output (e.g. negative requests or unknown enum)", async () => {
    const badSchemaPayload = {
      fields: {
        currentProvider: { value: "openai", source: "explicit" },
        currentModelId: { value: "gpt-5.4", source: "explicit" },
        monthlyRequests: { value: -50, source: "explicit" },
        avgInputTokens: { value: 500, source: "explicit" },
        avgOutputTokens: { value: 100, source: "explicit" },
        taskType: { value: "invalid_task", source: "explicit" },
        qualityRequirement: { value: "balanced", source: "explicit" },
        repeatedPrefixSharePercent: { value: 10, source: "explicit" },
        batchEligibleSharePercent: { value: 0, source: "explicit" },
      },
      clarificationQuestions: [],
    };

    const { clientFactory } = makeMockClientFactory(async () => ({
      text: JSON.stringify(badSchemaPayload),
    }));

    const result = await extractWorkloadFromPrompt(
      { prompt: "Run -50 requests per month on GPT-5.4." },
      { config: MOCK_GEMINI_CONFIG, clientFactory },
    );

    expect(result).toMatchObject({
      ok: false,
      code: "INVALID_LLM_SCHEMA",
      httpStatus: 502,
    });
  });

  it("5. flags unknown models and provider/model mismatches rather than accepting them", async () => {
    const unknownModelPayload = {
      fields: {
        currentProvider: { value: "openai", source: "explicit" },
        currentModelId: { value: "gpt-99-imaginary", source: "explicit" },
        monthlyRequests: { value: 10_000, source: "explicit" },
        avgInputTokens: { value: 1_000, source: "explicit" },
        avgOutputTokens: { value: 200, source: "explicit" },
        taskType: { value: "chat", source: "explicit" },
        qualityRequirement: { value: "balanced", source: "explicit" },
        repeatedPrefixSharePercent: { value: 0, source: "explicit" },
        batchEligibleSharePercent: { value: 0, source: "explicit" },
      },
      clarificationQuestions: [],
    };

    const { clientFactory } = makeMockClientFactory(async () => ({
      text: JSON.stringify(unknownModelPayload),
    }));

    const result = await extractWorkloadFromPrompt(
      {
        prompt:
          "I run 10,000 chat requests per month on OpenAI gpt-99-imaginary.",
      },
      { config: MOCK_GEMINI_CONFIG, clientFactory },
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.extraction.fields.currentModelId.value).toBeNull();
      expect(result.extraction.fields.currentModelId.source).toBe("missing");
      expect(result.extraction.invalidFields.currentModelId).toMatch(
        /not in the verified model catalog/i,
      );
      expect(result.extraction.missingFields).toContain("currentModelId");
      expect(result.extraction.warnings.length).toBeGreaterThan(0);
    }
  });

  it("6. returns an actionable 503 error when GEMINI_API_KEY is missing without faking responses", async () => {
    const { generateContent, clientFactory } = makeMockClientFactory(
      async () => ({ text: "{}" }),
    );

    const result = await extractWorkloadFromPrompt(
      { prompt: "I run 10,000 chat requests per month using GPT-5.4." },
      { config: null, clientFactory },
    );

    expect(generateContent).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      ok: false,
      code: "MISSING_API_KEY",
      httpStatus: 503,
    });
  });

  it("7. rejects oversized input before making any Gemini SDK call", async () => {
    const { generateContent, clientFactory } = makeMockClientFactory(
      async () => ({ text: "{}" }),
    );
    const oversizedPrompt = "a".repeat(MAX_NATURAL_LANGUAGE_PROMPT_LENGTH + 1);

    const result = await extractWorkloadFromPrompt(
      { prompt: oversizedPrompt },
      { config: MOCK_GEMINI_CONFIG, clientFactory },
    );

    expect(generateContent).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      ok: false,
      code: "INVALID_INPUT",
      httpStatus: 400,
    });
  });

  it("8. does NOT fallback on 400, 401, 403, 429, or timeouts", async () => {
    const logger = makeMockLogger();

    const timeoutMock = makeMockClientFactory(async () => {
      const err = new Error("Aborted");
      err.name = "AbortError";
      throw err;
    });

    const timeoutResult = await extractWorkloadFromPrompt(
      { prompt: "I run 10,000 chat requests per month using GPT-5.4." },
      {
        config: MOCK_GEMINI_CONFIG,
        clientFactory: timeoutMock.clientFactory,
        logger,
      },
    );

    expect(timeoutMock.generateContent).toHaveBeenCalledTimes(1);
    expect(timeoutResult).toMatchObject({
      ok: false,
      code: "TIMEOUT",
      httpStatus: 504,
    });

    const badReqMock = makeMockClientFactory(async () => {
      throw new ApiError({
        status: 400,
        message: "INVALID_ARGUMENT: malformed request",
      });
    });

    const badReqResult = await extractWorkloadFromPrompt(
      { prompt: "I run 10,000 chat requests per month using GPT-5.4." },
      {
        config: MOCK_GEMINI_CONFIG,
        clientFactory: badReqMock.clientFactory,
        logger,
      },
    );

    expect(badReqMock.generateContent).toHaveBeenCalledTimes(1);
    expect(badReqResult).toMatchObject({
      ok: false,
      code: "PROVIDER_ERROR",
      httpStatus: 502,
    });

    const quotaMock = makeMockClientFactory(async () => {
      throw new ApiError({
        status: 429,
        message: JSON.stringify({
          error: {
            code: 429,
            status: "RESOURCE_EXHAUSTED",
            message: "Free tier quota exceeded",
            details: [
              {
                "@type": "type.googleapis.com/google.rpc.RetryInfo",
                retryDelay: "18s",
              },
            ],
          },
        }),
      });
    });

    const quotaResult = await extractWorkloadFromPrompt(
      { prompt: "I run 10,000 chat requests per month using GPT-5.4." },
      {
        config: MOCK_GEMINI_CONFIG,
        clientFactory: quotaMock.clientFactory,
        logger,
      },
    );

    expect(quotaMock.generateContent).toHaveBeenCalledTimes(1);
    expect(quotaResult).toMatchObject({
      ok: false,
      code: "RATE_LIMITED",
      httpStatus: 429,
      retryAfterSeconds: 18,
    });

    for (const status of [401, 403]) {
      const authMock = makeMockClientFactory(async () => {
        throw new ApiError({
          status,
          message: "API_KEY_INVALID",
        });
      });

      const authResult = await extractWorkloadFromPrompt(
        { prompt: "I run 10,000 chat requests per month using GPT-5.4." },
        {
          config: MOCK_GEMINI_CONFIG,
          clientFactory: authMock.clientFactory,
          logger,
        },
      );

      expect(authMock.generateContent).toHaveBeenCalledTimes(1);
      expect(authResult).toMatchObject({
        ok: false,
        code: "PROVIDER_AUTH_ERROR",
        httpStatus: 502,
      });
    }
  });

  it("9. retries transient 503 with exponential backoff and falls back to gemini-3.1-flash-lite when primary stays unavailable", async () => {
    const logger = makeMockLogger();
    const sleepCalls: number[] = [];
    const validPayload = {
      fields: {
        currentProvider: { value: "openai", source: "explicit" },
        currentModelId: { value: "gpt-5.4", source: "explicit" },
        monthlyRequests: { value: 25_000, source: "explicit" },
        avgInputTokens: { value: 1_000, source: "explicit" },
        avgOutputTokens: { value: 250, source: "explicit" },
        taskType: { value: "chat", source: "explicit" },
        qualityRequirement: { value: "balanced", source: "explicit" },
        repeatedPrefixSharePercent: { value: 0, source: "explicit" },
        batchEligibleSharePercent: { value: 0, source: "explicit" },
      },
      clarificationQuestions: [],
    };

    const fallbackMock = makeMockClientFactory(async ({ model }) => {
      if (model === "gemini-3.5-flash-lite") {
        throw new ApiError({
          status: 503,
          message: JSON.stringify({
            error: {
              code: 503,
              status: "UNAVAILABLE",
              message: "The model is overloaded.",
            },
          }),
        });
      }
      return { text: JSON.stringify(validPayload) };
    });

    const result = await extractWorkloadFromPrompt(
      { prompt: "I run 25,000 chat requests per month using OpenAI GPT-5.4." },
      {
        config: MOCK_GEMINI_CONFIG,
        clientFactory: fallbackMock.clientFactory,
        logger,
        sleep: async (ms) => {
          sleepCalls.push(ms);
        },
        random: () => 0.5,
      },
    );

    // 1 initial primary attempt + 1 backoff retry on primary + 1 fallback attempt = 3 calls
    expect(fallbackMock.generateContent).toHaveBeenCalledTimes(3);
    expect(sleepCalls).toEqual([400]);
    expect(fallbackMock.generateContent.mock.calls[0]?.[0]?.model).toBe(
      "gemini-3.5-flash-lite",
    );
    expect(fallbackMock.generateContent.mock.calls[1]?.[0]?.model).toBe(
      "gemini-3.5-flash-lite",
    );
    expect(fallbackMock.generateContent.mock.calls[2]?.[0]?.model).toBe(
      "gemini-3.1-flash-lite",
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.extraction.modelUsed).toBe("gemini-3.1-flash-lite");
    }

    expect(logger.info).toHaveBeenCalledWith(
      "[ai-intake] Gemini extraction completed",
      expect.objectContaining({
        handledByModel: "gemini-3.1-flash-lite",
        attempt: "fallback",
        fallbackAttempted: true,
        primaryModel: "gemini-3.5-flash-lite",
      }),
    );
  });

  it("10. returns safe 503 error and logs redacted details when primary and all fallbacks fail", async () => {
    const logger = makeMockLogger();
    const { generateContent, clientFactory } = makeMockClientFactory(async () => {
      const err = Object.assign(
        new ApiError({
          status: 503,
          message: JSON.stringify({
            error: {
              code: 503,
              status: "UNAVAILABLE",
              message: `Service overloaded for key ${MOCK_GEMINI_CONFIG.apiKey} with Bearer secret-token-123`,
              details: [{ reason: "BACKEND_OVERLOAD" }],
            },
          }),
        }),
        { headers: new Headers({ "retry-after": "12" }) },
      );
      throw err;
    });

    const result = await extractWorkloadFromPrompt(
      { prompt: "I run 10,000 chat requests per month using GPT-5.4." },
      { config: MOCK_GEMINI_CONFIG, clientFactory, logger, sleep: FAST_SLEEP },
    );

    // 1 primary + 1 primary retry + 2 fallback models (gemini-3.1-flash-lite, gemini-3.8-flash) = 4 calls
    expect(generateContent).toHaveBeenCalledTimes(4);
    expect(generateContent.mock.calls[0]?.[0]?.model).toBe(
      "gemini-3.5-flash-lite",
    );
    expect(generateContent.mock.calls[1]?.[0]?.model).toBe(
      "gemini-3.5-flash-lite",
    );
    expect(generateContent.mock.calls[2]?.[0]?.model).toBe(
      "gemini-3.1-flash-lite",
    );
    expect(generateContent.mock.calls[3]?.[0]?.model).toBe("gemini-3.8-flash");

    expect(result).toMatchObject({
      ok: false,
      code: "SERVICE_UNAVAILABLE",
      httpStatus: 503,
      retryAfterSeconds: 12,
    });
    if (!result.ok) {
      expect(result.message).toContain("12s");
    }

    expect(logger.error).toHaveBeenCalledTimes(4);
    const loggedMeta = JSON.stringify(logger.error.mock.calls);
    expect(loggedMeta).toContain("503");
    expect(loggedMeta).toContain("UNAVAILABLE");
    expect(loggedMeta).toContain("BACKEND_OVERLOAD");
    expect(loggedMeta).toContain("gemini-3.5-flash-lite");
    expect(loggedMeta).toContain("gemini-3.1-flash-lite");
    expect(loggedMeta).toContain("gemini-3.8-flash");
    expect(loggedMeta).not.toContain(MOCK_GEMINI_CONFIG.apiKey);
    expect(loggedMeta).not.toContain("secret-token-123");
    expect(loggedMeta).toContain("[REDACTED]");
  });

  it("11. recovers on primary retry for transient 500/503 without switching models", async () => {
    const validPayload = {
      fields: {
        currentProvider: { value: "openai", source: "explicit" },
        currentModelId: { value: "gpt-5.4", source: "explicit" },
        monthlyRequests: { value: 50_000, source: "explicit" },
        avgInputTokens: { value: 1_200, source: "explicit" },
        avgOutputTokens: { value: 300, source: "explicit" },
        taskType: { value: "chat", source: "explicit" },
        qualityRequirement: { value: "balanced", source: "explicit" },
        repeatedPrefixSharePercent: { value: 25, source: "explicit" },
        batchEligibleSharePercent: { value: 10, source: "explicit" },
      },
      clarificationQuestions: [],
    };
    let calls = 0;
    const { generateContent, clientFactory } = makeMockClientFactory(async () => {
      calls += 1;
      if (calls === 1) {
        throw new ApiError({
          status: 500,
          message: JSON.stringify({
            error: { code: 500, status: "INTERNAL", message: "Transient glitch" },
          }),
        });
      }
      return { text: JSON.stringify(validPayload) };
    });

    const result = await extractWorkloadFromPrompt(
      { prompt: "I run 50,000 chat requests per month using GPT-5.4." },
      { config: MOCK_GEMINI_CONFIG, clientFactory, sleep: FAST_SLEEP },
    );

    expect(generateContent).toHaveBeenCalledTimes(2);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.extraction.modelUsed).toBe("gemini-3.5-flash-lite");
    }
  });

  it("12. respects overall 15s timeout budget across retries/fallback", async () => {
    let nowMs = 1_000_000;
    const { generateContent, clientFactory } = makeMockClientFactory(async () => {
      // Simulate a slow attempt that consumes almost the entire 5_000ms budget
      nowMs += 4_500;
      throw new ApiError({
        status: 503,
        message: JSON.stringify({
          error: { code: 503, status: "UNAVAILABLE", message: "Overloaded" },
        }),
      });
    });

    const result = await extractWorkloadFromPrompt(
      { prompt: "I run 10,000 chat requests per month using GPT-5.4." },
      {
        config: MOCK_GEMINI_CONFIG,
        clientFactory,
        sleep: FAST_SLEEP,
        now: () => nowMs,
      },
    );

    // Remaining time (< 1,500ms) prevents sleeping/calling fallback indefinitely
    expect(generateContent).toHaveBeenCalledTimes(1);
    expect(result.ok).toBe(false);
  });

  it("11. keeps manual workload entry UI fully usable when GEMINI_API_KEY is unconfigured", () => {
    const intakeHtml = renderToStaticMarkup(
      <NaturalLanguageIntake
        aiIntakeConfigured={false}
        onApplyExtraction={() => {}}
      />,
    );
    const formHtml = renderToStaticMarkup(
      <WorkloadIntakePanel
        initialValues={DEFAULT_WORKLOAD_INPUT}
        restoredFromStorage={false}
        onDraftChange={() => {}}
        onSubmitWorkload={() => {}}
        onResetConfirm={() => {}}
      />,
    );

    expect(intakeHtml).toContain("Describe your workload");
    expect(intakeHtml).toContain("GEMINI_API_KEY");
    expect(intakeHtml).toContain("Or enter parameters manually below");
    expect(formHtml).toContain("Analyze Workload Profile");
    expect(formHtml).not.toContain("<fieldset disabled");
  });
});
