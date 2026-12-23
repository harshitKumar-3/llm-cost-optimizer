import { neon } from "@neondatabase/serverless";
import { getServerEnvStatus, requireDatabaseUrl } from "@/lib/env";

export interface SqlQueryExecutor {
  query: (
    queryText: string,
    params?: unknown[],
  ) => Promise<Record<string, unknown>[]>;
}

export class DatabaseConfigurationError extends Error {
  readonly code = "DATABASE_NOT_CONFIGURED";
  readonly httpStatus = 503;

  constructor(
    message = "Neon PostgreSQL is not configured (DATABASE_URL missing).",
  ) {
    super(message);
    this.name = "DatabaseConfigurationError";
  }
}

export class DuplicateLeadError extends Error {
  readonly code = "DUPLICATE_LEAD";
  readonly httpStatus = 409;

  constructor(
    message = "An inquiry with this work email has already been submitted.",
  ) {
    super(message);
    this.name = "DuplicateLeadError";
  }
}

export interface ClassifiedDatabaseError {
  httpStatus: number;
  code: string;
  message: string;
  pgCode?: string;
}

export function isDatabaseConfigured(): boolean {
  return getServerEnvStatus().databaseConfigured;
}

/**
 * Creates a server-only Neon SQL query client on demand.
 * Refuses execution in browser runtimes and fails explicitly if DATABASE_URL is missing.
 */
export function getNeonSqlClient(): SqlQueryExecutor {
  if (typeof window !== "undefined") {
    throw new Error(
      "Database client cannot be initialized in a browser context.",
    );
  }

  let databaseUrl: string;
  try {
    databaseUrl = requireDatabaseUrl();
  } catch {
    throw new DatabaseConfigurationError();
  }

  const sql = neon(databaseUrl);
  return {
    query: async (queryText: string, params: unknown[] = []) => {
      const rows = await sql.query(queryText, params);
      return rows as Record<string, unknown>[];
    },
  };
}

function extractPgErrorCode(error: unknown): string | undefined {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof (error as { code?: unknown }).code === "string"
  ) {
    return (error as { code: string }).code;
  }
  return undefined;
}

export function isUniqueViolationError(error: unknown): boolean {
  return extractPgErrorCode(error) === "23505";
}

/**
 * Converts unknown database / Neon driver errors into safe client-facing metadata
 * without ever exposing connection strings, SQL queries, PII, or stack traces.
 */
export function classifyDatabaseError(error: unknown): ClassifiedDatabaseError {
  if (error instanceof DatabaseConfigurationError) {
    return {
      httpStatus: error.httpStatus,
      code: error.code,
      message: error.message,
    };
  }

  if (error instanceof DuplicateLeadError) {
    return {
      httpStatus: error.httpStatus,
      code: error.code,
      message: error.message,
    };
  }

  const pgCode = extractPgErrorCode(error);
  if (pgCode === "23505") {
    return {
      httpStatus: 409,
      code: "DUPLICATE_RECORD",
      message: "A matching record already exists.",
      pgCode,
    };
  }

  if (pgCode === "42P01") {
    return {
      httpStatus: 503,
      code: "DATABASE_SCHEMA_NOT_INITIALIZED",
      message:
        "Database tables are not initialized yet. Run the database initialization script before saving.",
      pgCode,
    };
  }

  if (pgCode === "23514" || pgCode === "23502" || pgCode === "22P02") {
    return {
      httpStatus: 400,
      code: "DATABASE_CONSTRAINT_ERROR",
      message: "Submitted data violated a database validation constraint.",
      pgCode,
    };
  }

  return {
    httpStatus: 503,
    code: "DATABASE_UNAVAILABLE",
    message:
      "Database service is currently unavailable. Local browser fallback remains active.",
    pgCode,
  };
}
