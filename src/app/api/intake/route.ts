import { NextResponse } from "next/server";
import { naturalLanguageIntakeSchema } from "@/lib/ai/intake-schema";
import { extractWorkloadFromPrompt } from "@/lib/ai/intake-service";
import {
  computeActualAiSpendMicroUsd,
  estimateMaxIntakeCostMicroUsd,
  releaseDailyAiReservation,
  reserveDailyAiBudget,
  settleDailyAiReservation,
} from "@/lib/db/ai-usage-repository";
import { enforcePersistentRateLimit } from "@/lib/db/rate-limiter";
import { getGeminiIntakeConfig, getRateLimitConfig } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        code: "INVALID_JSON",
        message: "Request body must be valid JSON.",
      },
      { status: 400 },
    );
  }

  const rawPrompt =
    typeof body === "object" &&
    body !== null &&
    "prompt" in body &&
    typeof body.prompt === "string"
      ? body.prompt
      : "";

  // Preserve strict prompt validation (including 4000-char limit) before rate limits or AI calls
  const inputValidation = naturalLanguageIntakeSchema.safeParse({
    prompt: rawPrompt,
  });
  if (!inputValidation.success) {
    return NextResponse.json(
      {
        code: "INVALID_INPUT",
        message:
          inputValidation.error.issues[0]?.message ??
          "Workload description failed validation.",
      },
      { status: 400 },
    );
  }

  const geminiConfig = getGeminiIntakeConfig();
  if (!geminiConfig) {
    return NextResponse.json(
      {
        code: "MISSING_API_KEY",
        message:
          "AI workload intake is not configured on the server (GEMINI_API_KEY is missing). Configure a free-tier Gemini Developer API key or continue using the manual workload form.",
      },
      { status: 503 },
    );
  }

  // Persistent per-client rate limiting (fail closed on DB unavailability)
  const rateConfig = getRateLimitConfig();
  const rateLimit = await enforcePersistentRateLimit({
    request,
    routeKey: "intake",
    maxRequests: rateConfig.intakeMaxRequests,
    windowSeconds: rateConfig.intakeWindowSeconds,
    salt: rateConfig.salt,
  });

  if (!rateLimit.allowed) {
    const headers: HeadersInit | undefined =
      !rateLimit.unavailable
        ? { "Retry-After": String(rateLimit.retryAfterSeconds) }
        : undefined;

    return NextResponse.json(
      {
        code: rateLimit.code,
        message: rateLimit.message,
        ...(!rateLimit.unavailable
          ? { retryAfterSeconds: rateLimit.retryAfterSeconds }
          : {}),
      },
      { status: rateLimit.httpStatus, headers },
    );
  }

  // Atomic daily AI spend cap reservation (<= $5.00 USD/day; fails closed on DB unavailability)
  const validPrompt = inputValidation.data.prompt;
  const estimatedMicroUsd = estimateMaxIntakeCostMicroUsd({
    promptLengthChars: validPrompt.length,
    primaryModelId: geminiConfig.model,
    fallbackModelId: geminiConfig.fallbackModel,
  });

  const reservation = await reserveDailyAiBudget({
    modelId: geminiConfig.model,
    estimatedMicroUsd,
  });

  if (!reservation.ok) {
    const retryAfter =
      "retryAfterSeconds" in reservation
        ? reservation.retryAfterSeconds
        : undefined;
    const headers: HeadersInit | undefined =
      retryAfter !== undefined
        ? { "Retry-After": String(retryAfter) }
        : undefined;

    return NextResponse.json(
      {
        code: reservation.code,
        message: reservation.message,
        ...(retryAfter !== undefined ? { retryAfterSeconds: retryAfter } : {}),
      },
      { status: reservation.httpStatus, headers },
    );
  }

  let settled = false;
  try {
    const result = await extractWorkloadFromPrompt({ prompt: validPrompt });

    if (!result.ok) {
      await releaseDailyAiReservation({
        reservationId: reservation.reservationId,
      });
      settled = true;

      const headers: HeadersInit | undefined =
        result.retryAfterSeconds !== undefined
          ? { "Retry-After": String(result.retryAfterSeconds) }
          : undefined;

      return NextResponse.json(
        {
          code: result.code,
          message: result.message,
          ...(result.retryAfterSeconds !== undefined
            ? { retryAfterSeconds: result.retryAfterSeconds }
            : {}),
        },
        { status: result.httpStatus, headers },
      );
    }

    const usageCost = computeActualAiSpendMicroUsd(
      result.usage?.attempts ?? [],
      validPrompt.length,
      result.extraction.modelUsed,
    );

    await settleDailyAiReservation({
      reservationId: reservation.reservationId,
      actualMicroUsd: usageCost.actualMicroUsd,
      inputTokens: usageCost.totalInputTokens,
      outputTokens: usageCost.totalOutputTokens,
    });
    settled = true;

    return NextResponse.json(
      {
        status: "extracted",
        extraction: result.extraction,
      },
      { status: 200 },
    );
  } catch {
    if (!settled) {
      await releaseDailyAiReservation({
        reservationId: reservation.reservationId,
      });
    }
    return NextResponse.json(
      {
        code: "PROVIDER_ERROR",
        message:
          "Unable to complete AI workload extraction right now. Please use the manual workload form.",
      },
      { status: 502 },
    );
  }
}
