import { optimizeWorkloadCost } from "@/lib/cost-engine";
import { getNeonSqlClient, type SqlQueryExecutor } from "@/lib/db/client";
import { buildDefaultWorkloadProfileName } from "@/lib/db/validation";
import type {
  ProviderId,
  QualityRequirement,
  SavedWorkloadProfile,
  TaskType,
  WorkloadInput,
} from "@/types";

function parseNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function toIsoTimestamp(value: unknown): string {
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === "string" && value.trim().length > 0) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }
  return new Date(0).toISOString();
}

function mapWorkloadRow(row: Record<string, unknown>): SavedWorkloadProfile {
  const workload: WorkloadInput = {
    currentProvider: row.current_provider as ProviderId,
    currentModelId: String(row.current_model_id),
    monthlyRequests: Number(row.monthly_requests),
    avgInputTokens: Number(row.avg_input_tokens),
    avgOutputTokens: Number(row.avg_output_tokens),
    taskType: row.task_type as TaskType,
    qualityRequirement: row.quality_requirement as QualityRequirement,
    repeatedPrefixSharePercent: Number(row.repeated_prefix_share_percent),
    batchEligibleSharePercent: Number(row.batch_eligible_share_percent),
  };

  const rawStatus = String(row.analysis_status ?? "baseline_unavailable");
  const analysisStatus: "calculated" | "baseline_unavailable" =
    rawStatus === "calculated" ? "calculated" : "baseline_unavailable";

  return {
    id: String(row.id),
    profileName: String(row.profile_name),
    workload,
    baselineMonthlySpendUsd: parseNullableNumber(row.baseline_monthly_spend_usd),
    optimizedMonthlySpendUsd: parseNullableNumber(
      row.optimized_monthly_spend_usd,
    ),
    monthlySavingsUsd: parseNullableNumber(row.monthly_savings_usd),
    bestRecommendedModelId:
      typeof row.best_recommended_model_id === "string"
        ? row.best_recommended_model_id
        : null,
    analysisStatus,
    createdAt: toIsoTimestamp(row.created_at),
    updatedAt: toIsoTimestamp(row.updated_at),
  };
}

export interface SaveWorkloadProfileParams {
  sessionId: string;
  workload: WorkloadInput;
  profileName?: string;
}

const INSERT_WORKLOAD_PROFILE_SQL = `
INSERT INTO workload_profiles (
  session_id,
  profile_name,
  current_provider,
  current_model_id,
  monthly_requests,
  avg_input_tokens,
  avg_output_tokens,
  task_type,
  quality_requirement,
  repeated_prefix_share_percent,
  batch_eligible_share_percent,
  baseline_monthly_spend_usd,
  optimized_monthly_spend_usd,
  monthly_savings_usd,
  best_recommended_model_id,
  analysis_status
)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
RETURNING
  id,
  profile_name,
  current_provider,
  current_model_id,
  monthly_requests,
  avg_input_tokens,
  avg_output_tokens,
  task_type,
  quality_requirement,
  repeated_prefix_share_percent,
  batch_eligible_share_percent,
  baseline_monthly_spend_usd,
  optimized_monthly_spend_usd,
  monthly_savings_usd,
  best_recommended_model_id,
  analysis_status,
  created_at,
  updated_at
`.trim();

const LIST_WORKLOAD_PROFILES_SQL = `
SELECT
  id,
  profile_name,
  current_provider,
  current_model_id,
  monthly_requests,
  avg_input_tokens,
  avg_output_tokens,
  task_type,
  quality_requirement,
  repeated_prefix_share_percent,
  batch_eligible_share_percent,
  baseline_monthly_spend_usd,
  optimized_monthly_spend_usd,
  monthly_savings_usd,
  best_recommended_model_id,
  analysis_status,
  created_at,
  updated_at
FROM workload_profiles
WHERE session_id = $1
ORDER BY updated_at DESC, created_at DESC
LIMIT $2
`.trim();

const GET_WORKLOAD_PROFILE_BY_ID_SQL = `
SELECT
  id,
  profile_name,
  current_provider,
  current_model_id,
  monthly_requests,
  avg_input_tokens,
  avg_output_tokens,
  task_type,
  quality_requirement,
  repeated_prefix_share_percent,
  batch_eligible_share_percent,
  baseline_monthly_spend_usd,
  optimized_monthly_spend_usd,
  monthly_savings_usd,
  best_recommended_model_id,
  analysis_status,
  created_at,
  updated_at
FROM workload_profiles
WHERE session_id = $1 AND id = $2
LIMIT 1
`.trim();

const DELETE_WORKLOAD_PROFILE_BY_ID_SQL = `
DELETE FROM workload_profiles
WHERE session_id = $1 AND id = $2
RETURNING id
`.trim();

/**
 * Persists a validated workload configuration alongside its server-computed
 * deterministic cost summary (preserving NULL when pricing is unavailable).
 */
export async function saveWorkloadProfile(
  params: SaveWorkloadProfileParams,
  sqlClient?: SqlQueryExecutor,
): Promise<SavedWorkloadProfile> {
  const client = sqlClient ?? getNeonSqlClient();
  const analysis = optimizeWorkloadCost(params.workload);
  const resolvedName =
    params.profileName && params.profileName.trim().length > 0
      ? params.profileName.trim()
      : buildDefaultWorkloadProfileName(params.workload);

  const rows = await client.query(INSERT_WORKLOAD_PROFILE_SQL, [
    params.sessionId,
    resolvedName,
    params.workload.currentProvider,
    params.workload.currentModelId,
    params.workload.monthlyRequests,
    params.workload.avgInputTokens,
    params.workload.avgOutputTokens,
    params.workload.taskType,
    params.workload.qualityRequirement,
    params.workload.repeatedPrefixSharePercent,
    params.workload.batchEligibleSharePercent,
    analysis.currentMonthlySpendUsd,
    analysis.optimizedMonthlySpendUsd,
    analysis.monthlySavingsUsd,
    analysis.bestOption?.modelId ?? null,
    analysis.status,
  ]);

  const row = rows[0];
  if (!row) {
    throw new Error("Insert workload profile returned no row.");
  }

  return mapWorkloadRow(row);
}

export async function listWorkloadProfiles(
  sessionId: string,
  limit = 20,
  sqlClient?: SqlQueryExecutor,
): Promise<SavedWorkloadProfile[]> {
  const client = sqlClient ?? getNeonSqlClient();
  const safeLimit = Math.min(50, Math.max(1, Math.trunc(limit)));
  const rows = await client.query(LIST_WORKLOAD_PROFILES_SQL, [
    sessionId,
    safeLimit,
  ]);
  return rows.map(mapWorkloadRow);
}

export async function getWorkloadProfileById(
  sessionId: string,
  profileId: string,
  sqlClient?: SqlQueryExecutor,
): Promise<SavedWorkloadProfile | null> {
  const client = sqlClient ?? getNeonSqlClient();
  const rows = await client.query(GET_WORKLOAD_PROFILE_BY_ID_SQL, [
    sessionId,
    profileId,
  ]);
  const row = rows[0];
  return row ? mapWorkloadRow(row) : null;
}

export async function deleteWorkloadProfileById(
  sessionId: string,
  profileId: string,
  sqlClient?: SqlQueryExecutor,
): Promise<boolean> {
  const client = sqlClient ?? getNeonSqlClient();
  const rows = await client.query(DELETE_WORKLOAD_PROFILE_BY_ID_SQL, [
    sessionId,
    profileId,
  ]);
  return rows.length > 0;
}
