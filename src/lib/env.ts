import { z } from "zod";

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_GEMINI_FALLBACK_MODEL = "gemini-3.1-flash-lite";
export const DEFAULT_GEMINI_TIMEOUT_MS = 15_000;

export const MAX_ALLOWED_AI_DAILY_SPEND_CAP_USD = 5;
export const DEFAULT_AI_DAILY_SPEND_CAP_USD = 5;
export const DEFAULT_AI_DAILY_MAX_REQUESTS = 1_000;

export const DEFAULT_RATE_LIMIT_INTAKE_MAX = 10;
export const DEFAULT_RATE_LIMIT_INTAKE_WINDOW_SECONDS = 60;
export const DEFAULT_RATE_LIMIT_LEADS_MAX = 5;
export const DEFAULT_RATE_LIMIT_LEADS_WINDOW_SECONDS = 300;

const serverEnvSchema = z.object({
  DATABASE_URL: z.string().trim().optional(),
  RESEND_API_KEY: z.string().trim().optional(),
  RESEND_FROM_EMAIL: z.string().trim().optional(),
  RESEND_OWNER_EMAIL: z.string().trim().optional(),
  GEMINI_API_KEY: z.string().trim().optional(),
  GEMINI_MODEL: z.string().trim().optional(),
  GEMINI_FALLBACK_MODEL: z.string().trim().optional(),
  GEMINI_TIMEOUT_MS: z.string().trim().optional(),
  RATE_LIMIT_INTAKE_MAX: z.string().trim().optional(),
  RATE_LIMIT_INTAKE_WINDOW_SECONDS: z.string().trim().optional(),
  RATE_LIMIT_LEADS_MAX: z.string().trim().optional(),
  RATE_LIMIT_LEADS_WINDOW_SECONDS: z.string().trim().optional(),
  RATE_LIMIT_SALT: z.string().trim().optional(),
  AI_DAILY_SPEND_CAP_USD: z.string().trim().optional(),
  AI_DAILY_MAX_REQUESTS: z.string().trim().optional(),
  NEXT_PUBLIC_APP_URL: z.string().trim().optional(),
});

const emailAddressSchema = z.string().trim().email();

export interface ServerEnvStatus {
  databaseConfigured: boolean;
  resendConfigured: boolean;
  aiIntakeConfigured: boolean;
}

export interface GeminiIntakeConfig {
  apiKey: string;
  model: string;
  fallbackModel: string | null;
  timeoutMs: number;
}

export interface ResendEmailConfig {
  apiKey: string;
  fromEmail: string;
  ownerEmail: string | null;
}

export interface RateLimitConfig {
  intakeMaxRequests: number;
  intakeWindowSeconds: number;
  leadsMaxRequests: number;
  leadsWindowSeconds: number;
  salt: string;
}

export interface AiDailyBudgetConfig {
  dailyCapMicroUsd: number;
  dailyCapUsd: number;
  dailyMaxRequests: number;
}

function parseBoundedInt(
  rawValue: string | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  if (!rawValue) {
    return fallback;
  }
  const parsed = Number(rawValue);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.trunc(parsed)));
}

function isValidEmailFormat(candidate: string | undefined): candidate is string {
  if (!candidate) {
    return false;
  }
  return emailAddressSchema.safeParse(candidate).success;
}

function readServerEnv() {
  return serverEnvSchema.parse({
    DATABASE_URL: process.env.DATABASE_URL,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    RESEND_FROM_EMAIL: process.env.RESEND_FROM_EMAIL,
    RESEND_OWNER_EMAIL: process.env.RESEND_OWNER_EMAIL,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMINI_MODEL: process.env.GEMINI_MODEL,
    GEMINI_FALLBACK_MODEL: process.env.GEMINI_FALLBACK_MODEL,
    GEMINI_TIMEOUT_MS: process.env.GEMINI_TIMEOUT_MS,
    RATE_LIMIT_INTAKE_MAX: process.env.RATE_LIMIT_INTAKE_MAX,
    RATE_LIMIT_INTAKE_WINDOW_SECONDS:
      process.env.RATE_LIMIT_INTAKE_WINDOW_SECONDS,
    RATE_LIMIT_LEADS_MAX: process.env.RATE_LIMIT_LEADS_MAX,
    RATE_LIMIT_LEADS_WINDOW_SECONDS:
      process.env.RATE_LIMIT_LEADS_WINDOW_SECONDS,
    RATE_LIMIT_SALT: process.env.RATE_LIMIT_SALT,
    AI_DAILY_SPEND_CAP_USD: process.env.AI_DAILY_SPEND_CAP_USD,
    AI_DAILY_MAX_REQUESTS: process.env.AI_DAILY_MAX_REQUESTS,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  });
}

export function getServerEnvStatus(): ServerEnvStatus {
  const env = readServerEnv();
  return {
    databaseConfigured: Boolean(env.DATABASE_URL),
    resendConfigured: Boolean(
      env.RESEND_API_KEY && isValidEmailFormat(env.RESEND_FROM_EMAIL),
    ),
    aiIntakeConfigured: Boolean(env.GEMINI_API_KEY),
  };
}

export function getGeminiIntakeConfig(): GeminiIntakeConfig | null {
  const env = readServerEnv();
  if (!env.GEMINI_API_KEY) {
    return null;
  }

  const model = env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
  const fallbackCandidate =
    env.GEMINI_FALLBACK_MODEL === undefined
      ? DEFAULT_GEMINI_FALLBACK_MODEL
      : env.GEMINI_FALLBACK_MODEL;
  const fallbackModel =
    fallbackCandidate && fallbackCandidate !== model ? fallbackCandidate : null;

  const parsedTimeout = env.GEMINI_TIMEOUT_MS
    ? Number(env.GEMINI_TIMEOUT_MS)
    : DEFAULT_GEMINI_TIMEOUT_MS;
  const timeoutMs =
    Number.isFinite(parsedTimeout) &&
    parsedTimeout >= 1_000 &&
    parsedTimeout <= 60_000
      ? Math.round(parsedTimeout)
      : DEFAULT_GEMINI_TIMEOUT_MS;

  return {
    apiKey: env.GEMINI_API_KEY,
    model,
    fallbackModel,
    timeoutMs,
  };
}

export function getResendConfig(): ResendEmailConfig | null {
  const env = readServerEnv();
  if (!env.RESEND_API_KEY || !isValidEmailFormat(env.RESEND_FROM_EMAIL)) {
    return null;
  }

  const ownerEmail = isValidEmailFormat(env.RESEND_OWNER_EMAIL)
    ? env.RESEND_OWNER_EMAIL.trim()
    : null;

  return {
    apiKey: env.RESEND_API_KEY,
    fromEmail: env.RESEND_FROM_EMAIL.trim(),
    ownerEmail,
  };
}

export function getRateLimitConfig(): RateLimitConfig {
  const env = readServerEnv();
  return {
    intakeMaxRequests: parseBoundedInt(
      env.RATE_LIMIT_INTAKE_MAX,
      DEFAULT_RATE_LIMIT_INTAKE_MAX,
      1,
      1_000,
    ),
    intakeWindowSeconds: parseBoundedInt(
      env.RATE_LIMIT_INTAKE_WINDOW_SECONDS,
      DEFAULT_RATE_LIMIT_INTAKE_WINDOW_SECONDS,
      5,
      86_400,
    ),
    leadsMaxRequests: parseBoundedInt(
      env.RATE_LIMIT_LEADS_MAX,
      DEFAULT_RATE_LIMIT_LEADS_MAX,
      1,
      1_000,
    ),
    leadsWindowSeconds: parseBoundedInt(
      env.RATE_LIMIT_LEADS_WINDOW_SECONDS,
      DEFAULT_RATE_LIMIT_LEADS_WINDOW_SECONDS,
      5,
      86_400,
    ),
    salt: env.RATE_LIMIT_SALT || "llm-cost-optimizer-rate-limit",
  };
}

/**
 * Resolves the strict daily AI spend cap in micro-USD (1e-6 USD),
 * never allowing an environment override above $5.00 USD/day.
 */
export function getAiDailyBudgetConfig(): AiDailyBudgetConfig {
  const env = readServerEnv();
  const rawCap = env.AI_DAILY_SPEND_CAP_USD
    ? Number(env.AI_DAILY_SPEND_CAP_USD)
    : DEFAULT_AI_DAILY_SPEND_CAP_USD;

  const safeUsd =
    Number.isFinite(rawCap) && rawCap > 0
      ? Math.min(MAX_ALLOWED_AI_DAILY_SPEND_CAP_USD, rawCap)
      : DEFAULT_AI_DAILY_SPEND_CAP_USD;

  const dailyCapMicroUsd = Math.round(safeUsd * 1_000_000);
  const dailyCapUsd = dailyCapMicroUsd / 1_000_000;

  return {
    dailyCapMicroUsd,
    dailyCapUsd,
    dailyMaxRequests: parseBoundedInt(
      env.AI_DAILY_MAX_REQUESTS,
      DEFAULT_AI_DAILY_MAX_REQUESTS,
      1,
      50_000,
    ),
  };
}

export function requireDatabaseUrl(): string {
  const { DATABASE_URL } = readServerEnv();
  if (!DATABASE_URL) {
    throw new Error("DATABASE_URL is not configured in the server environment.");
  }
  return DATABASE_URL;
}

export function requireResendConfig(): ResendEmailConfig {
  const config = getResendConfig();
  if (!config) {
    throw new Error(
      "RESEND_API_KEY and a valid verified RESEND_FROM_EMAIL must be configured in the server environment.",
    );
  }
  return config;
}
