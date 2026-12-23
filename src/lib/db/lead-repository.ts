import {
  DuplicateLeadError,
  getNeonSqlClient,
  isUniqueViolationError,
  type SqlQueryExecutor,
} from "@/lib/db/client";
import type { LeadCaptureInput } from "@/types";

export interface LeadSubmissionReceipt {
  id: string;
  createdAt: string;
}

const INSERT_LEAD_SQL = `
INSERT INTO captured_leads (
  name,
  work_email,
  normalized_email,
  company,
  message,
  source_context
)
VALUES ($1, $2, $3, $4, $5, $6)
RETURNING id, created_at
`.trim();

/**
 * Inserts a validated, sanitized lead submission into Neon PostgreSQL.
 * Enforces case-insensitive duplicate prevention via normalized_email UNIQUE index.
 */
export async function createLeadSubmission(
  input: LeadCaptureInput,
  sqlClient?: SqlQueryExecutor,
): Promise<LeadSubmissionReceipt> {
  const client = sqlClient ?? getNeonSqlClient();
  const normalizedEmail = input.workEmail.trim().toLowerCase();

  try {
    const rows = await client.query(INSERT_LEAD_SQL, [
      input.name,
      input.workEmail,
      normalizedEmail,
      input.company,
      input.message ?? null,
      "dashboard_lead_form",
    ]);

    const row = rows[0];
    if (!row) {
      throw new Error("Insert lead returned no confirmation row.");
    }

    const createdAt =
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : typeof row.created_at === "string"
          ? row.created_at
          : new Date().toISOString();

    return {
      id: String(row.id),
      createdAt,
    };
  } catch (error) {
    if (isUniqueViolationError(error)) {
      throw new DuplicateLeadError();
    }
    throw error;
  }
}
