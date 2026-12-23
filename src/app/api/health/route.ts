import { NextResponse } from "next/server";
import { getServerEnvStatus } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET() {
  const services = getServerEnvStatus();

  return NextResponse.json(
    {
      status: "ok",
      app: "llm-cost-optimizer",
      services,
      timestamp: new Date().toISOString(),
    },
    { status: 200 },
  );
}
