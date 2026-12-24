import { workloadInputSchema } from "@/lib/ai/intake-schema";
import type { WorkloadInput } from "@/types";

export const MAX_SHARE_QUERY_LENGTH = 1_024;

const SHARE_QUERY_KEYS = [
  "share",
  "provider",
  "model",
  "requests",
  "inputTokens",
  "outputTokens",
  "task",
  "quality",
  "prefixPct",
  "batchPct",
] as const;

/**
 * Encodes strictly non-PII WorkloadInput parameters into deterministic URLSearchParams.
 * Never includes names, emails, companies, session IDs, profile names, or DB identifiers.
 */
export function encodeWorkloadShareParams(workload: WorkloadInput): URLSearchParams {
  const validated = workloadInputSchema.parse(workload);
  const params = new URLSearchParams();
  params.set("share", "1");
  params.set("provider", validated.currentProvider);
  params.set("model", validated.currentModelId);
  params.set("requests", String(validated.monthlyRequests));
  params.set("inputTokens", String(validated.avgInputTokens));
  params.set("outputTokens", String(validated.avgOutputTokens));
  params.set("task", validated.taskType);
  params.set("quality", validated.qualityRequirement);
  params.set("prefixPct", String(validated.repeatedPrefixSharePercent));
  params.set("batchPct", String(validated.batchEligibleSharePercent));
  return params;
}

/**
 * Builds a complete PII-free shareable URL for the given validated workload.
 */
export function buildShareableWorkloadUrl(
  workload: WorkloadInput,
  origin: string,
  pathname = "/",
): string {
  const params = encodeWorkloadShareParams(workload);
  const cleanOrigin = origin.replace(/\/+$/, "");
  const cleanPath = pathname.startsWith("/") ? pathname : `/${pathname}`;
  return `${cleanOrigin}${cleanPath}?${params.toString()}`;
}

export type ParseSharedWorkloadResult =
  | { status: "none" }
  | { status: "ok"; workload: WorkloadInput }
  | { status: "invalid"; reason: string };

function parseStrictFiniteNumber(raw: string | null): number | null {
  if (raw === null || raw.trim() === "") {
    return null;
  }
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
}

/**
 * Safely parses and validates a shared workload query string.
 * Rejects oversized, malformed, or schema-invalid links without throwing or reading PII.
 */
export function parseSharedWorkloadFromSearch(
  rawSearch: string,
): ParseSharedWorkloadResult {
  const normalized = rawSearch.startsWith("?") ? rawSearch.slice(1) : rawSearch;
  if (!normalized) {
    return { status: "none" };
  }

  if (normalized.length > MAX_SHARE_QUERY_LENGTH) {
    return {
      status: "invalid",
      reason: "Shared workload link exceeded the maximum allowed length and was ignored.",
    };
  }

  let params: URLSearchParams;
  try {
    params = new URLSearchParams(normalized);
  } catch {
    return {
      status: "invalid",
      reason: "Shared workload link could not be parsed.",
    };
  }

  const hasShareFlag = params.get("share") === "1";
  const hasAnyWorkloadParam = SHARE_QUERY_KEYS.some(
    (key) => key !== "share" && params.has(key),
  );
  if (!hasShareFlag && !hasAnyWorkloadParam) {
    return { status: "none" };
  }

  const candidate = {
    currentProvider: params.get("provider"),
    currentModelId: params.get("model"),
    monthlyRequests: parseStrictFiniteNumber(params.get("requests")),
    avgInputTokens: parseStrictFiniteNumber(params.get("inputTokens")),
    avgOutputTokens: parseStrictFiniteNumber(params.get("outputTokens")),
    taskType: params.get("task"),
    qualityRequirement: params.get("quality"),
    repeatedPrefixSharePercent: parseStrictFiniteNumber(params.get("prefixPct")),
    batchEligibleSharePercent: parseStrictFiniteNumber(params.get("batchPct")),
  };

  const parsed = workloadInputSchema.safeParse(candidate);
  if (!parsed.success) {
    return {
      status: "invalid",
      reason:
        parsed.error.issues[0]?.message ??
        "Shared workload link contained invalid or unsupported parameters.",
    };
  }

  return {
    status: "ok",
    workload: parsed.data,
  };
}
