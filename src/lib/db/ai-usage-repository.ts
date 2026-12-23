import {
  classifyDatabaseError,
  getNeonSqlClient,
  isDatabaseConfigured,
  type SqlQueryExecutor,
} from "@/lib/db/client";
import {
  getAiDailyBudgetConfig,
  MAX_ALLOWED_AI_DAILY_SPEND_CAP_USD,
} from "@/lib/env";
import { getModelById } from "@/lib/models/pricing-registry";

export const HARD_DAILY_SPEND_CAP_MICRO_USD =
  MAX_ALLOWED_AI_DAILY_SPEND_CAP_USD * 1_000_000; // $5.00 USD exact limit

const ESTIMATED_SYSTEM_PROMPT_TOKENS = 950;
const ESTIMATED_MAX_OUTPUT_TOKENS = 900;
const FALLBACK_CONSERVATIVE_INPUT_PER_M_USD = 2.0;
const FALLBACK_CONSERVATIVE_OUTPUT_PER_M_USD = 12.0;

export interface AiCallAttemptUsage {
  modelId: string;
  inputTokens: number;
  outputTokens: number;
  cachedTokens?: number;
}

export interface ReserveAiBudgetParams {
  modelId: string;
  estimatedMicroUsd: number;
  dailyCapMicroUsd?: number;
  dailyMaxRequests?: number;
  nowMs?: number;
  sqlClient?: SqlQueryExecutor;
}

export type ReserveAiBudgetOutcome =
  | {
      ok: true;
      reservationId: string;
      usageDate: string;
      reservedMicroUsd: number;
      dailyCapMicroUsd: number;
    }
  | {
      ok: false;
      httpStatus: 429;
      code: "DAILY_AI_CAP_REACHED";
      retryAfterSeconds: number;
      message: string;
    }
  | {
      ok: false;
      httpStatus: number;
      code: string;
      message: string;
    };

function resolveConservativeModelRatesPerMillion(
  modelId: string,
  useMaximumFutureOrIntro: boolean,
): {
  inputPerMillionUsd: number;
  outputPerMillionUsd: number;
  cachedInputPerMillionUsd: number;
} {
  const catalogEntry = getModelById(modelId);
  if (!catalogEntry || catalogEntry.pricing.status !== "verified") {
    return {
      inputPerMillionUsd: FALLBACK_CONSERVATIVE_INPUT_PER_M_USD,
      outputPerMillionUsd: FALLBACK_CONSERVATIVE_OUTPUT_PER_M_USD,
      cachedInputPerMillionUsd: FALLBACK_CONSERVATIVE_INPUT_PER_M_USD,
    };
  }

  const p = catalogEntry.pricing;
  let inputPerMillionUsd = p.inputPerMillionUsd;
  let outputPerMillionUsd = p.outputPerMillionUsd;
  let cachedInputPerMillionUsd =
    p.cachedInputPerMillionUsd ?? p.inputPerMillionUsd;

  if (useMaximumFutureOrIntro && p.introductoryPricing) {
    inputPerMillionUsd = Math.max(
      inputPerMillionUsd,
      p.introductoryPricing.standardInputPerMillionUsd,
    );
    outputPerMillionUsd = Math.max(
      outputPerMillionUsd,
      p.introductoryPricing.standardOutputPerMillionUsd,
    );
    if (p.introductoryPricing.standardCachedInputPerMillionUsd !== null) {
      cachedInputPerMillionUsd = Math.max(
        cachedInputPerMillionUsd,
        p.introductoryPricing.standardCachedInputPerMillionUsd,
      );
    }
  }

  return {
    inputPerMillionUsd,
    outputPerMillionUsd,
    cachedInputPerMillionUsd,
  };
}

/**
 * Estimates worst-case request cost in micro-USD (1e-6 USD) BEFORE calling Gemini,
 * accounting for prompt size and potential single 503 fallback invocation.
 */
export function estimateMaxIntakeCostMicroUsd(params: {
  promptLengthChars: number;
  primaryModelId: string;
  fallbackModelId?: string | null;
}): number {
  const estimatedUserTokens = Math.max(
    10,
    Math.ceil(params.promptLengthChars / 3),
  );
  const totalEstimatedInputTokens =
    ESTIMATED_SYSTEM_PROMPT_TOKENS + estimatedUserTokens;

  const primaryRates = resolveConservativeModelRatesPerMillion(
    params.primaryModelId,
    true,
  );
  const primaryCeiling =
    totalEstimatedInputTokens * primaryRates.inputPerMillionUsd +
    ESTIMATED_MAX_OUTPUT_TOKENS * primaryRates.outputPerMillionUsd;

  let combinedCeiling = primaryCeiling;
  if (
    params.fallbackModelId &&
    params.fallbackModelId !== params.primaryModelId
  ) {
    const fallbackRates = resolveConservativeModelRatesPerMillion(
      params.fallbackModelId,
      true,
    );
    const fallbackCeiling =
      totalEstimatedInputTokens * fallbackRates.inputPerMillionUsd +
      ESTIMATED_MAX_OUTPUT_TOKENS * fallbackRates.outputPerMillionUsd;
    combinedCeiling = primaryCeiling + fallbackCeiling;
  }

  // Apply 1.25x safety margin and minimum 1,000 micro-USD ($0.001) floor per reservation
  return Math.max(1_000, Math.ceil(combinedCeiling * 1.25));
}

/**
 * Computes actual request cost in micro-USD from verified model rates and executed token usage.
 * Falls back to a conservative text-based estimate if SDK usageMetadata is omitted.
 */
export function computeActualAiSpendMicroUsd(
  attempts: readonly AiCallAttemptUsage[],
  fallbackPromptChars: number,
  fallbackModelId: string,
): {
  actualMicroUsd: number;
  totalInputTokens: number;
  totalOutputTokens: number;
} {
  if (attempts.length === 0) {
    const estIn =
      ESTIMATED_SYSTEM_PROMPT_TOKENS +
      Math.max(10, Math.ceil(fallbackPromptChars / 3));
    const estOut = 350;
    const rates = resolveConservativeModelRatesPerMillion(
      fallbackModelId,
      false,
    );
    const estCost = Math.max(
      1,
      Math.ceil(estIn * rates.inputPerMillionUsd + estOut * rates.outputPerMillionUsd),
    );
    return {
      actualMicroUsd: estCost,
      totalInputTokens: estIn,
      totalOutputTokens: estOut,
    };
  }

  let totalMicro = 0;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;

  for (const attempt of attempts) {
    const safeIn = Math.max(0, Math.trunc(attempt.inputTokens));
    const safeOut = Math.max(0, Math.trunc(attempt.outputTokens));
    const safeCached = Math.min(
      safeIn,
      Math.max(0, Math.trunc(attempt.cachedTokens ?? 0)),
    );
    const uncachedIn = safeIn - safeCached;

    const rates = resolveConservativeModelRatesPerMillion(
      attempt.modelId,
      false,
    );
    const attemptCost =
      uncachedIn * rates.inputPerMillionUsd +
      safeCached * rates.cachedInputPerMillionUsd +
      safeOut * rates.outputPerMillionUsd;

    totalMicro += attemptCost;
    totalInputTokens += safeIn;
    totalOutputTokens += safeOut;
  }

  return {
    actualMicroUsd: Math.max(1, Math.ceil(totalMicro)),
    totalInputTokens,
    totalOutputTokens,
  };
}

function getUtcDateAndResetSeconds(nowMs: number): {
  usageDate: string;
  retryAfterSeconds: number;
} {
  const now = new Date(nowMs);
  const usageDate = now.toISOString().slice(0, 10);
  const nextMidnightMs = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0,
    0,
  );
  const retryAfterSeconds = Math.max(
    1,
    Math.ceil((nextMidnightMs - nowMs) / 1_000),
  );
  return { usageDate, retryAfterSeconds };
}

const ENSURE_DAILY_USAGE_ROW_SQL = `
INSERT INTO ai_daily_usage (usage_date, daily_cap_micro_usd)
VALUES ($1::date, $2::bigint)
ON CONFLICT (usage_date) DO NOTHING
`.trim();

const ATOMIC_RESERVE_BUDGET_SQL = `
WITH reserved AS (
  UPDATE ai_daily_usage
  SET
    reserved_micro_usd = reserved_micro_usd + $2::bigint,
    active_reservations = active_reservations + 1,
    updated_at = NOW()
  WHERE usage_date = $1::date
    AND (reserved_micro_usd + settled_micro_usd + $2::bigint) <= LEAST(daily_cap_micro_usd, $3::bigint)
    AND (active_reservations + completed_requests) < $4::integer
  RETURNING usage_date, daily_cap_micro_usd, reserved_micro_usd, settled_micro_usd
),
audit_row AS (
  INSERT INTO ai_usage_reservations (id, usage_date, model_id, reserved_micro_usd, status)
  SELECT $5::uuid, usage_date, $6::varchar, $2::bigint, 'reserved'
  FROM reserved
  RETURNING id
)
SELECT
  (SELECT id FROM audit_row) AS reservation_id,
  r.usage_date,
  r.daily_cap_micro_usd,
  r.reserved_micro_usd,
  r.settled_micro_usd
FROM reserved r
`.trim();

const ATOMIC_SETTLE_RESERVATION_SQL = `
WITH settled_res AS (
  UPDATE ai_usage_reservations
  SET
    status = 'completed',
    actual_micro_usd = $2::bigint,
    input_tokens = $3::integer,
    output_tokens = $4::integer,
    settled_at = NOW()
  WHERE id = $1::uuid AND status = 'reserved'
  RETURNING usage_date, reserved_micro_usd
)
UPDATE ai_daily_usage d
SET
  reserved_micro_usd = GREATEST(0, d.reserved_micro_usd - s.reserved_micro_usd),
  active_reservations = GREATEST(0, d.active_reservations - 1),
  settled_micro_usd = d.settled_micro_usd + $2::bigint,
  completed_requests = d.completed_requests + 1,
  total_input_tokens = d.total_input_tokens + $3::bigint,
  total_output_tokens = d.total_output_tokens + $4::bigint,
  updated_at = NOW()
FROM settled_res s
WHERE d.usage_date = s.usage_date
RETURNING d.usage_date
`.trim();

const ATOMIC_RELEASE_RESERVATION_SQL = `
WITH released_res AS (
  UPDATE ai_usage_reservations
  SET
    status = 'released',
    actual_micro_usd = 0,
    settled_at = NOW()
  WHERE id = $1::uuid AND status = 'reserved'
  RETURNING usage_date, reserved_micro_usd
)
UPDATE ai_daily_usage d
SET
  reserved_micro_usd = GREATEST(0, d.reserved_micro_usd - r.reserved_micro_usd),
  active_reservations = GREATEST(0, d.active_reservations - 1),
  failed_requests = d.failed_requests + 1,
  updated_at = NOW()
FROM released_res r
WHERE d.usage_date = r.usage_date
RETURNING d.usage_date
`.trim();

/**
 * Atomically reserves an estimated slice of the strict daily AI spend cap (<= $5/day)
 * in Neon PostgreSQL before executing any Gemini API call.
 * Concurrent requests serialize on the row lock in UPDATE ai_daily_usage so they cannot overshoot the cap.
 * Fails closed (503) if persistence is unavailable.
 */
export async function reserveDailyAiBudget(
  params: ReserveAiBudgetParams,
): Promise<ReserveAiBudgetOutcome> {
  if (!params.sqlClient && !isDatabaseConfigured()) {
    return {
      ok: false,
      httpStatus: 503,
      code: "AI_BUDGET_UNAVAILABLE",
      message:
        "AI usage cap enforcement is unavailable because DATABASE_URL is not configured. Please use the manual workload form.",
    };
  }

  const budgetDefaults = getAiDailyBudgetConfig();
  const safeCapMicroUsd = Math.min(
    HARD_DAILY_SPEND_CAP_USD_CLAMP(
      params.dailyCapMicroUsd ?? budgetDefaults.dailyCapMicroUsd,
    ),
    HARD_DAILY_SPEND_CAP_MICRO_USD,
  );
  const safeMaxRequests = Math.max(
    1,
    Math.trunc(params.dailyMaxRequests ?? budgetDefaults.dailyMaxRequests),
  );
  const safeEstimatedMicroUsd = Math.max(
    1,
    Math.ceil(params.estimatedMicroUsd),
  );

  const nowMs = params.nowMs ?? Date.now();
  const { usageDate, retryAfterSeconds } = getUtcDateAndResetSeconds(nowMs);
  const reservationId = crypto.randomUUID();

  try {
    const client = params.sqlClient ?? getNeonSqlClient();
    await client.query(ENSURE_DAILY_USAGE_ROW_SQL, [
      usageDate,
      safeCapMicroUsd,
    ]);

    const rows = await client.query(ATOMIC_RESERVE_BUDGET_SQL, [
      usageDate,
      safeEstimatedMicroUsd,
      safeCapMicroUsd,
      safeMaxRequests,
      reservationId,
      params.modelId.slice(0, 80),
    ]);

    const row = rows[0];
    if (!row || !row.reservation_id) {
      return {
        ok: false,
        httpStatus: 429,
        code: "DAILY_AI_CAP_REACHED",
        retryAfterSeconds,
        message: `Daily AI extraction budget reached ($${(safeCapMicroUsd / 1_000_000).toFixed(2)} USD/day safety limit). Please try again tomorrow UTC or use the manual workload form.`,
      };
    }

    return {
      ok: true,
      reservationId: String(row.reservation_id),
      usageDate,
      reservedMicroUsd: safeEstimatedMicroUsd,
      dailyCapMicroUsd: safeCapMicroUsd,
    };
  } catch (error) {
    const classified = classifyDatabaseError(error);
    console.error("[ai-budget] Daily AI reservation failed", {
      code: classified.code,
      pgCode: classified.pgCode,
    });
    return {
      ok: false,
      httpStatus: classified.httpStatus,
      code: classified.code,
      message:
        "AI usage tracking is currently unavailable, so AI extraction cannot run right now. Please continue using the manual workload form.",
    };
  }
}

function HARD_DAILY_SPEND_CAP_USD_CLAMP(value: number): number {
  if (!Number.isFinite(value) || value < 0) {
    return 0;
  }
  return Math.min(HARD_DAILY_SPEND_CAP_MICRO_USD, Math.trunc(value));
}

export async function settleDailyAiReservation(params: {
  reservationId: string;
  actualMicroUsd: number;
  inputTokens: number;
  outputTokens: number;
  sqlClient?: SqlQueryExecutor;
}): Promise<boolean> {
  if (!params.sqlClient && !isDatabaseConfigured()) {
    return false;
  }

  try {
    const client = params.sqlClient ?? getNeonSqlClient();
    const rows = await client.query(ATOMIC_SETTLE_RESERVATION_SQL, [
      params.reservationId,
      Math.max(1, Math.trunc(params.actualMicroUsd)),
      Math.max(0, Math.trunc(params.inputTokens)),
      Math.max(0, Math.trunc(params.outputTokens)),
    ]);
    return rows.length > 0;
  } catch (error) {
    const classified = classifyDatabaseError(error);
    console.error("[ai-budget] Failed to settle AI reservation", {
      code: classified.code,
      pgCode: classified.pgCode,
    });
    return false;
  }
}

export async function releaseDailyAiReservation(params: {
  reservationId: string;
  sqlClient?: SqlQueryExecutor;
}): Promise<boolean> {
  if (!params.sqlClient && !isDatabaseConfigured()) {
    return false;
  }

  try {
    const client = params.sqlClient ?? getNeonSqlClient();
    const rows = await client.query(ATOMIC_RELEASE_RESERVATION_SQL, [
      params.reservationId,
    ]);
    return rows.length > 0;
  } catch (error) {
    const classified = classifyDatabaseError(error);
    console.error("[ai-budget] Failed to release AI reservation", {
      code: classified.code,
      pgCode: classified.pgCode,
    });
    return false;
  }
}
