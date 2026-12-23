import { NextResponse } from "next/server";
import { classifyDatabaseError, isDatabaseConfigured } from "@/lib/db/client";
import { readSessionIdFromRequest } from "@/lib/db/session";
import { uuidParamSchema } from "@/lib/db/validation";
import {
  deleteWorkloadProfileById,
  getWorkloadProfileById,
} from "@/lib/db/workload-repository";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json(
      {
        code: "INVALID_ID",
        message: "Workload profile ID must be a valid UUID.",
      },
      { status: 400 },
    );
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      {
        code: "DATABASE_NOT_CONFIGURED",
        message: "Neon PostgreSQL is not configured (DATABASE_URL missing).",
      },
      { status: 503 },
    );
  }

  const sessionId = readSessionIdFromRequest(request);
  if (!sessionId) {
    return NextResponse.json(
      {
        code: "WORKLOAD_NOT_FOUND",
        message: "Saved workload profile was not found for this browser session.",
      },
      { status: 404 },
    );
  }

  try {
    const profile = await getWorkloadProfileById(sessionId, parsedId.data);
    if (!profile) {
      return NextResponse.json(
        {
          code: "WORKLOAD_NOT_FOUND",
          message:
            "Saved workload profile was not found for this browser session.",
        },
        { status: 404 },
      );
    }

    return NextResponse.json({ profile }, { status: 200 });
  } catch (error) {
    const classified = classifyDatabaseError(error);
    console.error("[api/workloads/[id] GET] Database lookup failed", {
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

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json(
      {
        code: "INVALID_ID",
        message: "Workload profile ID must be a valid UUID.",
      },
      { status: 400 },
    );
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      {
        code: "DATABASE_NOT_CONFIGURED",
        message: "Neon PostgreSQL is not configured (DATABASE_URL missing).",
      },
      { status: 503 },
    );
  }

  const sessionId = readSessionIdFromRequest(request);
  if (!sessionId) {
    return NextResponse.json(
      {
        code: "WORKLOAD_NOT_FOUND",
        message: "Saved workload profile was not found for this browser session.",
      },
      { status: 404 },
    );
  }

  try {
    const deleted = await deleteWorkloadProfileById(sessionId, parsedId.data);
    if (!deleted) {
      return NextResponse.json(
        {
          code: "WORKLOAD_NOT_FOUND",
          message:
            "Saved workload profile was not found for this browser session.",
        },
        { status: 404 },
      );
    }

    return NextResponse.json(
      {
        status: "deleted",
        id: parsedId.data,
      },
      { status: 200 },
    );
  } catch (error) {
    const classified = classifyDatabaseError(error);
    console.error("[api/workloads/[id] DELETE] Database delete failed", {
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
