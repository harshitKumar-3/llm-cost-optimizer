import { NextResponse } from "next/server";
import { classifyDatabaseError, isDatabaseConfigured } from "@/lib/db/client";
import {
  generateAnonymousSessionId,
  getSessionCookieAttributes,
  readSessionIdFromRequest,
} from "@/lib/db/session";
import { saveWorkloadProfileRequestSchema } from "@/lib/db/validation";
import {
  listWorkloadProfiles,
  saveWorkloadProfile,
} from "@/lib/db/workload-repository";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      {
        code: "DATABASE_NOT_CONFIGURED",
        databaseConfigured: false,
        profiles: [],
        message:
          "Neon PostgreSQL is not configured (DATABASE_URL missing). Browser storage fallback remains active.",
      },
      { status: 503 },
    );
  }

  const sessionId = readSessionIdFromRequest(request);
  if (!sessionId) {
    return NextResponse.json(
      {
        databaseConfigured: true,
        profiles: [],
      },
      { status: 200 },
    );
  }

  try {
    const profiles = await listWorkloadProfiles(sessionId);
    return NextResponse.json(
      {
        databaseConfigured: true,
        profiles,
      },
      { status: 200 },
    );
  } catch (error) {
    const classified = classifyDatabaseError(error);
    console.error("[api/workloads GET] Database query failed", {
      code: classified.code,
      pgCode: classified.pgCode,
    });
    return NextResponse.json(
      {
        code: classified.code,
        databaseConfigured: true,
        message: classified.message,
      },
      { status: classified.httpStatus },
    );
  }
}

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

  const parsed = saveWorkloadProfileRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message: "Workload payload failed schema validation.",
        issues: parsed.error.issues,
      },
      { status: 400 },
    );
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      {
        code: "DATABASE_NOT_CONFIGURED",
        message:
          "Neon PostgreSQL is not configured (DATABASE_URL missing). Workload was not saved to the database.",
      },
      { status: 503 },
    );
  }

  const existingSessionId = readSessionIdFromRequest(request);
  const sessionId = existingSessionId ?? generateAnonymousSessionId();
  const { profileName, ...workload } = parsed.data;

  try {
    const profile = await saveWorkloadProfile({
      sessionId,
      workload,
      profileName,
    });

    const response = NextResponse.json(
      {
        status: "saved",
        profile,
      },
      { status: 201 },
    );

    const cookieAttrs = getSessionCookieAttributes(request);
    response.cookies.set(cookieAttrs.name, sessionId, {
      httpOnly: cookieAttrs.httpOnly,
      sameSite: cookieAttrs.sameSite,
      secure: cookieAttrs.secure,
      path: cookieAttrs.path,
      maxAge: cookieAttrs.maxAge,
    });

    return response;
  } catch (error) {
    const classified = classifyDatabaseError(error);
    console.error("[api/workloads POST] Database insert failed", {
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
}
