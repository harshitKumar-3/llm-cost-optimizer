import { NextResponse } from "next/server";
import { classifyDatabaseError, isDatabaseConfigured } from "@/lib/db/client";
import { createLeadSubmission } from "@/lib/db/lead-repository";
import { enforcePersistentRateLimit } from "@/lib/db/rate-limiter";
import { leadCaptureRequestSchema } from "@/lib/db/validation";
import { sendLeadNotificationEmails } from "@/lib/email/lead-notifications";
import { getRateLimitConfig } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        code: "INVALID_JSON",
        message: "Request body must be valid JSON.",
      },
      { status: 400 },
    );
  }

  const parsed = leadCaptureRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message: "Please correct the highlighted inquiry fields.",
        issues: parsed.error.issues.map((issue) => ({
          field: typeof issue.path[0] === "string" ? issue.path[0] : "form",
          message: issue.message,
        })),
      },
      { status: 400 },
    );
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      {
        code: "DATABASE_NOT_CONFIGURED",
        message:
          "Lead capture database is currently offline (DATABASE_URL is not configured).",
      },
      { status: 503 },
    );
  }

  // Persistent rate limit protection (fails safely on DB unavailability)
  const rateConfig = getRateLimitConfig();
  const rateLimit = await enforcePersistentRateLimit({
    request,
    routeKey: "leads",
    maxRequests: rateConfig.leadsMaxRequests,
    windowSeconds: rateConfig.leadsWindowSeconds,
    salt: rateConfig.salt,
  });

  if (!rateLimit.allowed) {
    const headers: HeadersInit | undefined = !rateLimit.unavailable
      ? { "Retry-After": String(rateLimit.retryAfterSeconds) }
      : undefined;

    return NextResponse.json(
      {
        code: rateLimit.code,
        message: rateLimit.message,
        ...(!rateLimit.unavailable
          ? { retryAfterSeconds: rateLimit.retryAfterSeconds }
          : {}),
      },
      { status: rateLimit.httpStatus, headers },
    );
  }

  try {
    await createLeadSubmission(parsed.data);
  } catch (error) {
    const classified = classifyDatabaseError(error);
    console.error("[api/leads POST] Lead persistence failed", {
      code: classified.code,
      pgCode: classified.pgCode,
    });
    return NextResponse.json(
      {
        code: classified.code,
        message: classified.message,
      },
      { status: classified.httpStatus },
    );
  }

  // Lead is safely persisted in Neon. Email delivery failures never roll back or fail the submission.
  const emailOutcome = await sendLeadNotificationEmails(parsed.data);

  return NextResponse.json(
    {
      status: "submitted",
      message: emailOutcome.userConfirmationSent
        ? "Thank you. Your inquiry has been received and a confirmation email has been sent."
        : "Thank you. Your inquiry has been received for engineering review.",
      emailNotifications: {
        confirmationSent: emailOutcome.userConfirmationSent,
        ownerNotified: emailOutcome.ownerNotificationSent,
      },
    },
    { status: 201 },
  );
}
