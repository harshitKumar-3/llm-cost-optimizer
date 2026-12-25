import { z } from "zod";
import { workloadInputSchema } from "@/lib/ai/intake-schema";
import {
  MAX_WORKLOAD_LINES,
  type WorkloadLine,
} from "@/lib/cost-engine/portfolio";
import type { WorkloadInput } from "@/types";

export const WORKLOAD_DRAFT_STORAGE_KEY =
  "llm-cost-optimizer:workload-draft:v1";
export const WORKLOAD_SUBMITTED_STORAGE_KEY =
  "llm-cost-optimizer:workload-submitted:v1";
export const WORKLOAD_LINES_STORAGE_KEY =
  "llm-cost-optimizer:workload-lines:v1";

const storedWorkloadLinesSchema = z
  .array(
    z.object({
      id: z.string().min(1).max(64),
      label: z.string().min(1).max(80),
      workload: workloadInputSchema,
    }),
  )
  .min(1)
  .max(MAX_WORKLOAD_LINES);

function isBrowserStorageAvailable(): boolean {
  return (
    typeof window !== "undefined" && typeof window.localStorage !== "undefined"
  );
}

/**
 * Reads and validates a stored workload configuration from localStorage.
 * Invalid, corrupted, or outdated payloads are discarded safely.
 */
export function loadStoredWorkload(key: string): WorkloadInput | null {
  if (!isBrowserStorageAvailable()) {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return null;
    }

    const parsedJson: unknown = JSON.parse(raw);
    const validated = workloadInputSchema.safeParse(parsedJson);
    if (!validated.success) {
      window.localStorage.removeItem(key);
      return null;
    }

    return validated.data;
  } catch {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore storage access errors in restricted browsing modes.
    }
    return null;
  }
}

export function saveStoredWorkload(key: string, workload: WorkloadInput): void {
  if (!isBrowserStorageAvailable()) {
    return;
  }

  const validated = workloadInputSchema.safeParse(workload);
  if (!validated.success) {
    return;
  }

  try {
    window.localStorage.setItem(key, JSON.stringify(validated.data));
  } catch {
    // Ignore storage quota or privacy-mode errors gracefully.
  }
}

export function loadStoredWorkloadLines(): WorkloadLine[] | null {
  if (!isBrowserStorageAvailable()) {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(WORKLOAD_LINES_STORAGE_KEY);
    if (!raw) {
      return null;
    }

    const parsedJson: unknown = JSON.parse(raw);
    const validated = storedWorkloadLinesSchema.safeParse(parsedJson);
    if (!validated.success) {
      window.localStorage.removeItem(WORKLOAD_LINES_STORAGE_KEY);
      return null;
    }

    return validated.data;
  } catch {
    try {
      window.localStorage.removeItem(WORKLOAD_LINES_STORAGE_KEY);
    } catch {
      // Ignore storage access errors in restricted browsing modes.
    }
    return null;
  }
}

export function saveStoredWorkloadLines(lines: readonly WorkloadLine[]): void {
  if (!isBrowserStorageAvailable()) {
    return;
  }

  const validated = storedWorkloadLinesSchema.safeParse(lines);
  if (!validated.success) {
    return;
  }

  try {
    window.localStorage.setItem(
      WORKLOAD_LINES_STORAGE_KEY,
      JSON.stringify(validated.data),
    );
  } catch {
    // Ignore storage quota or privacy-mode errors gracefully.
  }
}

export function clearStoredWorkloads(): void {
  if (!isBrowserStorageAvailable()) {
    return;
  }

  try {
    window.localStorage.removeItem(WORKLOAD_DRAFT_STORAGE_KEY);
    window.localStorage.removeItem(WORKLOAD_SUBMITTED_STORAGE_KEY);
    window.localStorage.removeItem(WORKLOAD_LINES_STORAGE_KEY);
  } catch {
    // Ignore storage access errors gracefully.
  }
}
