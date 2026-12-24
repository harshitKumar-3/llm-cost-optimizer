import { z } from "zod";
import { workloadInputSchema } from "@/lib/ai/intake-schema";
import { getModelById, getProviderById } from "@/lib/models/pricing-registry";
import type { WorkloadInput } from "@/types";

export const MAX_PROFILE_NAME_LENGTH = 120;
export const MAX_LEAD_NAME_LENGTH = 120;
export const MAX_LEAD_EMAIL_LENGTH = 254;
export const MAX_LEAD_COMPANY_LENGTH = 160;
export const MAX_LEAD_MESSAGE_LENGTH = 1500;

const TYPO_TOP_LEVEL_DOMAINS = new Set([
  "con",
  "cob",
  "cod",
  "cim",
  "cop",
  "clm",
  "cpm",
  "cmo",
  "ocm",
  "comm",
  "coom",
  "vom",
  "xom",
  "nett",
  "orgg",
  "ogr",
  "ogn",
]);

const COMMON_PROVIDER_DOMAIN_TYPOS: Record<string, string> = {
  "gmai.com": "gmail.com",
  "gmial.com": "gmail.com",
  "gmal.com": "gmail.com",
  "gmaill.com": "gmail.com",
  "gamil.com": "gmail.com",
  "gnail.com": "gmail.com",
  "gmali.com": "gmail.com",
  "gmsil.com": "gmail.com",
  "gmaik.com": "gmail.com",
  "yaho.com": "yahoo.com",
  "yahooo.com": "yahoo.com",
  "yhoo.com": "yahoo.com",
  "yahho.com": "yahoo.com",
  "yaoo.com": "yahoo.com",
  "yhaoo.com": "yahoo.com",
  "hotmal.com": "hotmail.com",
  "hotmai.com": "hotmail.com",
  "hotmial.com": "hotmail.com",
  "hotamil.com": "hotmail.com",
  "hotmaill.com": "hotmail.com",
  "homail.com": "hotmail.com",
  "outlok.com": "outlook.com",
  "outllok.com": "outlook.com",
  "outloo.com": "outlook.com",
  "otlook.com": "outlook.com",
  "oulook.com": "outlook.com",
  "iclod.com": "icloud.com",
  "icoud.com": "icloud.com",
  "iclould.com": "icloud.com",
  "protonmai.com": "protonmail.com",
  "protonmal.com": "protonmail.com",
};

const DOMAIN_LABEL_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const ALPHA_TLD_REGEX = /^[a-z]{2,24}$/;

/**
 * Validates email syntax and rejects malformed domains or common TLD typos
 * (such as `.con` instead of `.com`). Syntax validation does not guarantee deliverability.
 */
export function validateWorkEmailPolicy(email: string): string | null {
  const atIndex = email.indexOf("@");
  if (atIndex <= 0 || atIndex !== email.lastIndexOf("@")) {
    return "Enter a valid work email address.";
  }

  const localPart = email.slice(0, atIndex);
  const domain = email.slice(atIndex + 1);

  if (
    localPart.length > 64 ||
    localPart.startsWith(".") ||
    localPart.endsWith(".") ||
    localPart.includes("..")
  ) {
    return "Enter a valid work email address.";
  }

  if (
    domain.length === 0 ||
    domain.length > 253 ||
    domain.startsWith(".") ||
    domain.endsWith(".") ||
    domain.includes("..")
  ) {
    return "Enter a valid work email domain.";
  }

  const labels = domain.split(".");
  if (labels.length < 2) {
    return "Enter a work email address with a valid domain (e.g. name@company.com).";
  }

  for (const label of labels) {
    if (!DOMAIN_LABEL_REGEX.test(label)) {
      return "Enter a valid work email domain.";
    }
  }

  const tld = labels[labels.length - 1] ?? "";
  if (!ALPHA_TLD_REGEX.test(tld)) {
    return "Enter a work email address with a valid top-level domain.";
  }

  if (TYPO_TOP_LEVEL_DOMAINS.has(tld)) {
    return `Check the email domain (".${tld}" is not a valid top-level domain) and enter a valid work email address.`;
  }

  const suggestedProviderDomain = COMMON_PROVIDER_DOMAIN_TYPOS[domain];
  if (suggestedProviderDomain) {
    return `Check the email domain (did you mean "${suggestedProviderDomain}" instead of "${domain}"?) and enter a valid work email address.`;
  }

  return null;
}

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
        )
        .superRefine((email, ctx) => {
          const policyError = validateWorkEmailPolicy(email);
          if (policyError) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: policyError,
            });
          }
        }),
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
