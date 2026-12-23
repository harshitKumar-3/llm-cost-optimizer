import { createHash } from "node:crypto";
import { isIP } from "node:net";
import {
  classifyDatabaseError,
  getNeonSqlClient,
  isDatabaseConfigured,
  type SqlQueryExecutor,
} from "@/lib/db/client";
import { readSessionIdFromRequest } from "@/lib/db/session";

export type RateLimitRouteKey = "intake" | "leads";

export interface EnforceRateLimitParams {
  request: Request;
  routeKey: RateLimitRouteKey;
  maxRequests: number;
  windowSeconds: number;
  salt: string;
  nowMs?: number;
  sqlClient?: SqlQueryExecutor;
}

export type RateLimitOutcome =
  | {
      allowed: true;
      remaining: number;
      resetAtIso: string;
    }
  | {
      allowed: false;
      unavailable: false;
      httpStatus: 429;
      code: "RATE_LIMITED";
      retryAfterSeconds: number;
      message: string;
    }
  | {
      allowed: false;
      unavailable: true;
      httpStatus: number;
      code: string;
      message: string;
    };

function extractValidatedIp(rawValue: string | null): string | null {
  if (!rawValue) {
    return null;
  }

  for (const part of rawValue.split(",")) {
    const candidate = part.trim();
    if (candidate.length > 0 && candidate.length <= 64 && isIP(candidate) !== 0) {
      return candidate;
    }
  }

  return null;
}

/**
 * Resolves a validated, hashed client key without trusting arbitrary client headers
 * and without persisting raw IP addresses or personal information in PostgreSQL.
 */
export function resolveHashedRateLimitClientKey(
  request: Request,
  routeKey: RateLimitRouteKey,
  salt: string,
): string {
  const ip =
    extractValidatedIp(request.headers.get("x-vercel-forwarded-for")) ??
    extractValidatedIp(request.headers.get("cf-connecting-ip")) ??
    extractValidatedIp(request.headers.get("x-real-ip")) ??
    extractValidatedIp(request.headers.get("x-forwarded-for"));

  const sessionId = ip ? null : readSessionIdFromRequest(request);
  const identifier = ip
    ? `ip:${ip}`
    : sessionId
      ? `session:${sessionId}`
      : "anonymous:shared";

  return createHash("sha256")
    .update(`${routeKey}:${identifier}:${salt}`)
    .digest("hex");
}

const ATOMIC_RATE_LIMIT_SQL = `
INSERT INTO api_rate_limits (
  route_key,
  client_key_hash,
  window_start,
  window_seconds,
  request_count,
  expires_at,
  updated_at
)
VALUES ($1, $2, $3::timestamptz, $4, 1, $5::timestamptz, NOW())
ON CONFLICT (route_key, client_key_hash, window_start)
DO UPDATE SET
  request_count = api_rate_limits.request_count + 1,
  updated_at = NOW()
WHERE api_rate_limits.request_count < $6
RETURNING request_count, expires_at
`.trim();

/**
 * Atomically enforces a fixed-window persistent API rate limit in Neon PostgreSQL.
 * Fails closed (503) if persistence is unconfigured or unreachable so unlimited abuse is prevented.
 */
export async function enforcePersistentRateLimit(
  params: EnforceRateLimitParams,
): Promise<RateLimitOutcome> {
  if (!params.sqlClient && !isDatabaseConfigured()) {
    return {
      allowed: false,
      unavailable: true,
      httpStatus: 503,
      code: "RATE_LIMIT_UNAVAILABLE",
      message:
        "Request rate limiting is unavailable because DATABASE_URL is not configured.",
    };
  }

  const nowMs = params.nowMs ?? Date.now();
  const safeWindowSeconds = Math.max(1, Math.trunc(params.windowSeconds));
  const safeMaxRequests = Math.max(1, Math.trunc(params.maxRequests));
  const windowMs = safeWindowSeconds * 1_000;
  const bucketStartMs = Math.floor(nowMs / windowMs) * windowMs;
  const expiresAtMs = bucketStartMs + windowMs;
  const windowStartIso = new Date(bucketStartMs).toISOString();
  const expiresAtIso = new Date(expiresAtMs).toISOString();

  const clientKeyHash = resolveHashedRateLimitClientKey(
    params.request,
    params.routeKey,
    params.salt,
  );

  try {
    const client = params.sqlClient ?? getNeonSqlClient();
    const rows = await client.query(ATOMIC_RATE_LIMIT_SQL, [
      params.routeKey,
      clientKeyHash,
      windowStartIso,
      safeWindowSeconds,
      expiresAtIso,
      safeMaxRequests,
    ]);

    const row = rows[0];
    if (!row) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((expiresAtMs - nowMs) / 1_000),
      );
      return {
        allowed: false,
        unavailable: false,
        httpStatus: 429,
        code: "RATE_LIMITED",
        retryAfterSeconds,
        message: `Too many requests to this endpoint. Please retry in ${retryAfterSeconds}s.`,
      };
    }

    const count = Number(row.request_count ?? 1);
    return {
      allowed: true,
      remaining: Math.max(0, safeMaxRequests - count),
      resetAtIso: expiresAtIso,
    };
  } catch (error) {
    const classified = classifyDatabaseError(error);
    console.error("[rate-limiter] Persistent rate-limit check failed", {
      routeKey: params.routeKey,
      code: classified.code,
      pgCode: classified.pgCode,
    });
    return {
      allowed: false,
      unavailable: true,
      httpStatus: classified.httpStatus,
      code: classified.code,
      message:
        "Rate-limit verification is temporarily unavailable. Please retry shortly.",
    };
  }
}
