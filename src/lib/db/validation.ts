import { z } from "zod";
import { workloadInputSchema } from "@/lib/ai/intake-schema";
import { getModelById, getProviderById } from "@/lib/models/pricing-registry";
import type { WorkloadInput } from "@/types";

export const MAX_PROFILE_NAME_LENGTH = 120;
export const MAX_LEAD_NAME_LENGTH = 120;
export const MAX_LEAD_EMAIL_LENGTH = 254;
export const MAX_LEAD_COMPANY_LENGTH = 160;
export const MAX_LEAD_MESSAGE_LENGTH = 1500;

function stripControlCharacters(input: string): string {
  let result = "";
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    // Preserve tabs (9) and newlines (10, 13); strip other ASCII C0/DEL control chars
    if (
      (code >= 0 && code <= 8) ||
      code === 11 ||
      code === 12 ||
      (code >= 14 && code <= 31) ||
      code === 127
    ) {
      continue;
    }
    result += input[i];
  }
  return result;
}

/**
 * Strips ASCII control characters and collapses extraneous spacing to keep stored text clean.
 */
export function sanitizePlainText(value: string, multiline = false): string {
  const withoutControls = stripControlCharacters(value);
  if (multiline) {
    return withoutControls.replace(/\r\n/g, "\n").trim();
  }
  return withoutControls.replace(/\s+/g, " ").trim();
}

export const uuidParamSchema = z
  .string()
  .trim()
  .uuid("Workload profile ID must be a valid UUID.");

export const saveWorkloadProfileRequestSchema = workloadInputSchema.and(
  z.object({
    profileName: z
      .string()
      .transform((val) => sanitizePlainText(val, false))
      .pipe(
        z
          .string()
          .max(
            MAX_PROFILE_NAME_LENGTH,
            `Profile name cannot exceed ${MAX_PROFILE_NAME_LENGTH} characters.`,
          ),
      )
      .optional(),
  }),
);

export const leadCaptureRequestSchema = z.object({
  name: z
    .string()
    .transform((val) => sanitizePlainText(val, false))
    .pipe(
      z
        .string()
        .min(2, "Name must be at least 2 characters.")
        .max(
          MAX_LEAD_NAME_LENGTH,
          `Name cannot exceed ${MAX_LEAD_NAME_LENGTH} characters.`,
        ),
    ),
  workEmail: z
    .string()
    .transform((val) => sanitizePlainText(val, false).toLowerCase())
    .pipe(
      z
        .string()
        .email("Enter a valid work email address.")
        .max(
          MAX_LEAD_EMAIL_LENGTH,
          `Work email cannot exceed ${MAX_LEAD_EMAIL_LENGTH} characters.`,
        ),
    ),
  company: z
    .string()
    .transform((val) => sanitizePlainText(val, false))
    .pipe(
      z
        .string()
        .min(2, "Company name must be at least 2 characters.")
        .max(
          MAX_LEAD_COMPANY_LENGTH,
          `Company name cannot exceed ${MAX_LEAD_COMPANY_LENGTH} characters.`,
        ),
    ),
  message: z
    .string()
    .optional()
    .transform((val) => {
      if (val === undefined) {
        return undefined;
      }
      const cleaned = sanitizePlainText(val, true);
      return cleaned.length > 0 ? cleaned : undefined;
    })
    .pipe(
      z
        .string()
        .max(
          MAX_LEAD_MESSAGE_LENGTH,
          `Message cannot exceed ${MAX_LEAD_MESSAGE_LENGTH} characters.`,
        )
        .optional(),
    ),
});

export function buildDefaultWorkloadProfileName(workload: WorkloadInput): string {
  const provider = getProviderById(workload.currentProvider);
  const model = getModelById(workload.currentModelId);
  const raw = `${provider?.name ?? workload.currentProvider} · ${model?.displayName ?? workload.currentModelId}`;
  return sanitizePlainText(raw, false).slice(0, MAX_PROFILE_NAME_LENGTH);
}
