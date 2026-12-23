import { Resend } from "resend";
import { getResendConfig, type ResendEmailConfig } from "@/lib/env";
import type { LeadCaptureInput } from "@/types";

export interface ResendEmailSender {
  emails: {
    send(payload: {
      from: string;
      to: string | string[];
      replyTo?: string | string[];
      subject: string;
      html: string;
      text: string;
    }): Promise<{
      data: { id: string } | null;
      error: { message: string; name: string; statusCode?: number | null } | null;
    }>;
  };
}

export interface LeadEmailDependencies {
  config?: ResendEmailConfig | null;
  clientFactory?: (apiKey: string) => ResendEmailSender;
  logger?: {
    error: (message: string, meta: Record<string, unknown>) => void;
  };
}

export interface LeadEmailOutcome {
  configured: boolean;
  userConfirmationSent: boolean;
  ownerNotificationSent: boolean;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeEmailErrorMeta(error: unknown, apiKey: string): Record<string, unknown> {
  const statusCode =
    typeof error === "object" &&
    error !== null &&
    "statusCode" in error &&
    typeof (error as { statusCode?: unknown }).statusCode === "number"
      ? (error as { statusCode: number }).statusCode
      : undefined;

  const errorName =
    error instanceof Error
      ? error.name
      : typeof error === "object" &&
          error !== null &&
          "name" in error &&
          typeof (error as { name?: unknown }).name === "string"
        ? (error as { name: string }).name
        : "EmailDeliveryError";

  let detail =
    error instanceof Error
      ? error.message
      : typeof error === "object" &&
          error !== null &&
          "message" in error &&
          typeof (error as { message?: unknown }).message === "string"
        ? (error as { message: string }).message
        : "Email provider request failed";

  if (apiKey) {
    detail = detail.split(apiKey).join("[REDACTED]");
  }
  detail = detail.replace(/re_[A-Za-z0-9_]{12,}/g, "[REDACTED_KEY]");
  // Strip any accidental email strings before logging
  detail = detail.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[REDACTED_EMAIL]");

  return {
    errorName,
    ...(statusCode !== undefined ? { statusCode } : {}),
    reason: detail.slice(0, 160),
  };
}

function buildUserConfirmationEmail(lead: LeadCaptureInput) {
  const safeName = escapeHtml(lead.name);
  const safeCompany = escapeHtml(lead.company);
  const text = [
    `Hi ${lead.name},`,
    "",
    `We received your LLM Cost Optimizer review request for ${lead.company}.`,
    "Our engineering team will review your workload parameters and follow up by email.",
    "",
    "— LLM Cost Optimizer",
  ].join("\n");

  const html = [
    `<p>Hi ${safeName},</p>`,
    `<p>We received your <strong>LLM Cost Optimizer</strong> review request for <strong>${safeCompany}</strong>.</p>`,
    `<p>Our engineering team will review your workload parameters and follow up by email.</p>`,
    `<p>— LLM Cost Optimizer</p>`,
  ].join("");

  return {
    subject: "We received your LLM Cost Optimizer review request",
    text,
    html,
  };
}

function buildOwnerNotificationEmail(lead: LeadCaptureInput) {
  const safeName = escapeHtml(lead.name);
  const safeCompany = escapeHtml(lead.company);
  const safeEmail = escapeHtml(lead.workEmail);
  const safeMessage = lead.message ? escapeHtml(lead.message) : "None provided";

  const text = [
    "New LLM Cost Optimizer review request submitted:",
    `Name: ${lead.name}`,
    `Company: ${lead.company}`,
    `Work Email: ${lead.workEmail}`,
    `Notes: ${lead.message ?? "None provided"}`,
  ].join("\n");

  const html = [
    "<h3>New LLM Cost Optimizer Review Request</h3>",
    `<p><strong>Name:</strong> ${safeName}</p>`,
    `<p><strong>Company:</strong> ${safeCompany}</p>`,
    `<p><strong>Work Email:</strong> ${safeEmail}</p>`,
    `<p><strong>Notes:</strong> ${safeMessage}</p>`,
  ].join("");

  return {
    subject: `New review request from ${lead.company}`,
    text,
    html,
  };
}

/**
 * Attempts transactional confirmation and optional internal owner notification via Resend
 * AFTER lead persistence has succeeded. Never throws and never exposes secrets or PII in logs.
 */
export async function sendLeadNotificationEmails(
  lead: LeadCaptureInput,
  deps?: LeadEmailDependencies,
): Promise<LeadEmailOutcome> {
  if (typeof window !== "undefined") {
    return {
      configured: false,
      userConfirmationSent: false,
      ownerNotificationSent: false,
    };
  }

  const config =
    deps && "config" in deps ? (deps.config ?? null) : getResendConfig();

  if (!config) {
    return {
      configured: false,
      userConfirmationSent: false,
      ownerNotificationSent: false,
    };
  }

  const logError = deps?.logger?.error ?? ((m, meta) => console.error(m, meta));
  const client = deps?.clientFactory
    ? deps.clientFactory(config.apiKey)
    : (new Resend(config.apiKey) as unknown as ResendEmailSender);

  let userConfirmationSent = false;
  let ownerNotificationSent = false;

  // 1. Send confirmation email to the submitting user (from verified RESEND_FROM_EMAIL)
  try {
    const userContent = buildUserConfirmationEmail(lead);
    const result = await client.emails.send({
      from: config.fromEmail,
      to: [lead.workEmail],
      subject: userContent.subject,
      text: userContent.text,
      html: userContent.html,
    });

    if (!result.error && result.data?.id) {
      userConfirmationSent = true;
    } else {
      logError("[resend] User confirmation email was rejected", {
        recipientType: "user",
        ...sanitizeEmailErrorMeta(result.error, config.apiKey),
      });
    }
  } catch (error) {
    logError("[resend] User confirmation email threw unexpected error", {
      recipientType: "user",
      ...sanitizeEmailErrorMeta(error, config.apiKey),
    });
  }

  // 2. Send internal notification to owner ONLY when RESEND_OWNER_EMAIL is configured
  if (config.ownerEmail) {
    try {
      const ownerContent = buildOwnerNotificationEmail(lead);
      const result = await client.emails.send({
        from: config.fromEmail,
        to: [config.ownerEmail],
        replyTo: lead.workEmail,
        subject: ownerContent.subject,
        text: ownerContent.text,
        html: ownerContent.html,
      });

      if (!result.error && result.data?.id) {
        ownerNotificationSent = true;
      } else {
        logError("[resend] Internal owner notification was rejected", {
          recipientType: "owner",
          ...sanitizeEmailErrorMeta(result.error, config.apiKey),
        });
      }
    } catch (error) {
      logError("[resend] Internal owner notification threw unexpected error", {
        recipientType: "owner",
        ...sanitizeEmailErrorMeta(error, config.apiKey),
      });
    }
  }

  return {
    configured: true,
    userConfirmationSent,
    ownerNotificationSent,
  };
}
