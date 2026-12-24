import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { LeadCaptureCard } from "@/components/lead/lead-capture-card";
import { SavedWorkloadsPanel } from "@/components/workload/saved-workloads-panel";
import { DEFAULT_WORKLOAD_INPUT } from "@/lib/ai/intake-schema";

const mockQuery = vi.fn<
  (queryText: string, params?: unknown[]) => Promise<Record<string, unknown>[]>
>();

vi.mock("@neondatabase/serverless", () => ({
  neon: vi.fn(() => {
    const fn = async () => [];
    fn.query = mockQuery;
    return fn;
  }),
}));

import { POST as postLead } from "@/app/api/leads/route";
import { GET as listWorkloads, POST as postWorkload } from "@/app/api/workloads/route";
import {
  DELETE as deleteWorkloadByIdRoute,
  GET as getWorkloadByIdRoute,
} from "@/app/api/workloads/[id]/route";
import { leadCaptureRequestSchema } from "@/lib/db/validation";

const SAMPLE_SESSION_ID = "11111111-1111-4111-8111-111111111111";
const SAMPLE_WORKLOAD_ID = "22222222-2222-4222-8222-222222222222";

function makeSavedRow(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: SAMPLE_WORKLOAD_ID,
    profile_name: "OpenAI · GPT-5.4 mini",
    current_provider: "openai",
    current_model_id: "gpt-5.4-mini",
    monthly_requests: 10_000,
    avg_input_tokens: 800,
    avg_output_tokens: 250,
    task_type: "chat",
    quality_requirement: "balanced",
    repeated_prefix_share_percent: 0,
    batch_eligible_share_percent: 0,
    baseline_monthly_spend_usd: "17.2500",
    optimized_monthly_spend_usd: "10.0000",
    monthly_savings_usd: "7.2500",
    best_recommended_model_id: "deepseek-ai/DeepSeek-V4.1-Flash-1214",
    analysis_status: "calculated",
    created_at: "2026-12-23T12:00:00.000Z",
    updated_at: "2026-12-23T12:00:00.000Z",
    ...overrides,
  };
}

describe("Neon persistence, API routes, and lead capture", () => {
  const originalDatabaseUrl = process.env.DATABASE_URL;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.DATABASE_URL =
      "postgres://test-user:secret-password@ep-mock.neon.tech/neondb?sslmode=require";
  });

  afterEach(() => {
    if (originalDatabaseUrl === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = originalDatabaseUrl;
    }
    vi.restoreAllMocks();
  });

  it("1. handles missing DATABASE_URL gracefully across workload and lead endpoints without faking saves", async () => {
    delete process.env.DATABASE_URL;

    const getRes = await listWorkloads(
      new Request("http://localhost:3000/api/workloads"),
    );
    expect(getRes.status).toBe(503);
    const getBody = (await getRes.json()) as {
      code: string;
      databaseConfigured: boolean;
    };
    expect(getBody.code).toBe("DATABASE_NOT_CONFIGURED");
    expect(getBody.databaseConfigured).toBe(false);

    const postWorkloadRes = await postWorkload(
      new Request("http://localhost:3000/api/workloads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(DEFAULT_WORKLOAD_INPUT),
      }),
    );
    expect(postWorkloadRes.status).toBe(503);
    const postWorkloadBody = (await postWorkloadRes.json()) as { code: string };
    expect(postWorkloadBody.code).toBe("DATABASE_NOT_CONFIGURED");

    const postLeadRes = await postLead(
      new Request("http://localhost:3000/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Alex Rivera",
          workEmail: "alex@company.com",
          company: "Northstar AI",
        }),
      }),
    );
    expect(postLeadRes.status).toBe(503);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it("2. rejects invalid workload payloads and invalid UUID route params cleanly", async () => {
    const invalidPairRes = await postWorkload(
      new Request("http://localhost:3000/api/workloads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...DEFAULT_WORKLOAD_INPUT,
          currentProvider: "openai",
          currentModelId: "claude-opus-5-6",
          monthlyRequests: -5,
        }),
      }),
    );
    expect(invalidPairRes.status).toBe(400);
    const invalidPairJson = (await invalidPairRes.json()) as { code: string };
    expect(invalidPairJson.code).toBe("VALIDATION_ERROR");

    const malformedJsonRes = await postWorkload(
      new Request("http://localhost:3000/api/workloads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{bad-json",
      }),
    );
    expect(malformedJsonRes.status).toBe(400);

    const invalidUuidRes = await getWorkloadByIdRoute(
      new Request("http://localhost:3000/api/workloads/not-a-uuid"),
      { params: Promise.resolve({ id: "not-a-uuid" }) },
    );
    expect(invalidUuidRes.status).toBe(400);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it("3. saves validated workload profiles with parameterized SQL and issues HttpOnly session cookie", async () => {
    mockQuery.mockResolvedValueOnce([makeSavedRow()]);

    const res = await postWorkload(
      new Request("http://localhost:3000/api/workloads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...DEFAULT_WORKLOAD_INPUT,
          profileName: "Support Tier Evaluation",
        }),
      }),
    );

    expect(res.status).toBe(201);
    const payload = (await res.json()) as {
      status: string;
      profile: { id: string; profileName: string };
    };
    expect(payload.status).toBe("saved");
    expect(payload.profile.id).toBe(SAMPLE_WORKLOAD_ID);

    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("llm_optimizer_session=");
    expect(setCookie.toLowerCase()).toContain("httponly");

    expect(mockQuery).toHaveBeenCalledTimes(1);
    const [sqlText, params] = mockQuery.mock.calls[0]!;
    expect(sqlText).toContain("INSERT INTO workload_profiles");
    expect(sqlText).toContain("$1");
    expect(params?.[1]).toBe("Support Tier Evaluation");
  });

  it("4. retrieves and deletes session-scoped workload profiles and enforces session isolation", async () => {
    // List without session cookie returns empty list cleanly
    const noCookieList = await listWorkloads(
      new Request("http://localhost:3000/api/workloads"),
    );
    expect(noCookieList.status).toBe(200);
    expect(await noCookieList.json()).toEqual({
      databaseConfigured: true,
      profiles: [],
    });

    // List with session cookie returns parameterized rows
    mockQuery.mockResolvedValueOnce([makeSavedRow()]);
    const listRes = await listWorkloads(
      new Request("http://localhost:3000/api/workloads", {
        headers: { cookie: `llm_optimizer_session=${SAMPLE_SESSION_ID}` },
      }),
    );
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as {
      profiles: Array<{ id: string }>;
    };
    expect(listJson.profiles).toHaveLength(1);
    expect(mockQuery.mock.calls[0]?.[1]).toEqual([SAMPLE_SESSION_ID, 20]);

    // Get individual profile scoped to session
    mockQuery.mockResolvedValueOnce([makeSavedRow()]);
    const singleRes = await getWorkloadByIdRoute(
      new Request(`http://localhost:3000/api/workloads/${SAMPLE_WORKLOAD_ID}`, {
        headers: { cookie: `llm_optimizer_session=${SAMPLE_SESSION_ID}` },
      }),
      { params: Promise.resolve({ id: SAMPLE_WORKLOAD_ID }) },
    );
    expect(singleRes.status).toBe(200);

    // Cross-session delete returning 0 rows yields 404
    mockQuery.mockResolvedValueOnce([]);
    const missingDeleteRes = await deleteWorkloadByIdRoute(
      new Request(`http://localhost:3000/api/workloads/${SAMPLE_WORKLOAD_ID}`, {
        method: "DELETE",
        headers: { cookie: `llm_optimizer_session=${SAMPLE_SESSION_ID}` },
      }),
      { params: Promise.resolve({ id: SAMPLE_WORKLOAD_ID }) },
    );
    expect(missingDeleteRes.status).toBe(404);
  });

  it("5. validates, sanitizes, and deduplicates lead submissions without returning lead PII", async () => {
    const parsedInvalid = leadCaptureRequestSchema.safeParse({
      name: "A",
      workEmail: "invalid-email",
      company: "Co",
    });
    expect(parsedInvalid.success).toBe(false);

    mockQuery
      .mockResolvedValueOnce([{ request_count: 1, expires_at: "2026-12-23T12:05:00.000Z" }])
      .mockResolvedValueOnce([
        {
          id: "33333333-3333-4333-8333-333333333333",
          created_at: "2026-12-23T12:00:00.000Z",
        },
      ]);

    const createdRes = await postLead(
      new Request("http://localhost:3000/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "  Alex\u0007   Rivera ",
          workEmail: "  Alex@Company.COM ",
          company: "Northstar AI",
          message: "Looking for cost audit help.",
        }),
      }),
    );

    expect(createdRes.status).toBe(201);
    const createdJson = (await createdRes.json()) as Record<string, unknown>;
    expect(createdJson.status).toBe("submitted");
    expect(JSON.stringify(createdJson)).not.toContain("Alex@Company.COM");
    expect(mockQuery.mock.calls[1]?.[1]).toEqual([
      "Alex Rivera",
      "alex@company.com",
      "alex@company.com",
      "Northstar AI",
      "Looking for cost audit help.",
      "dashboard_lead_form",
    ]);

    // Simulate Postgres 23505 unique email violation after passing rate limit
    const duplicateError = Object.assign(
      new Error("duplicate key value violates unique constraint"),
      { code: "23505" },
    );
    mockQuery
      .mockResolvedValueOnce([{ request_count: 2, expires_at: "2026-12-23T12:05:00.000Z" }])
      .mockRejectedValueOnce(duplicateError);

    const dupRes = await postLead(
      new Request("http://localhost:3000/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Alex Rivera",
          workEmail: "alex@company.com",
          company: "Northstar AI",
        }),
      }),
    );
    expect(dupRes.status).toBe(409);
    const dupJson = (await dupRes.json()) as { code: string };
    expect(dupJson.code).toBe("DUPLICATE_LEAD");
  });

  it("6. maps database connection and schema failures safely without exposing secrets or stack traces", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    // Uninitialized schema (42P01)
    const missingSchemaErr = Object.assign(
      new Error('relation "workload_profiles" does not exist'),
      { code: "42P01" },
    );
    mockQuery.mockRejectedValueOnce(missingSchemaErr);

    const schemaRes = await listWorkloads(
      new Request("http://localhost:3000/api/workloads", {
        headers: { cookie: `llm_optimizer_session=${SAMPLE_SESSION_ID}` },
      }),
    );
    expect(schemaRes.status).toBe(503);
    const schemaText = await schemaRes.text();
    expect(schemaText).toContain("DATABASE_SCHEMA_NOT_INITIALIZED");
    expect(schemaText).not.toContain("secret-password");
    expect(schemaText).not.toContain("relation");

    // Generic network failure must never leak credentials
    mockQuery.mockRejectedValueOnce(
      new Error("connect ECONNREFUSED postgres://test-user:secret-password@ep-mock"),
    );
    const failureRes = await postLead(
      new Request("http://localhost:3000/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Jordan Lee",
          workEmail: "jordan@acme.io",
          company: "Acme Corp",
        }),
      }),
    );
    expect(failureRes.status).toBe(503);
    const failureText = await failureRes.text();
    expect(failureText).toContain("DATABASE_UNAVAILABLE");
    expect(failureText).not.toContain("secret-password");
    expect(failureText).not.toContain("ECONNREFUSED");

    // Verify server log never logs PII or connection secrets
    const serializedLogs = JSON.stringify(consoleSpy.mock.calls);
    expect(serializedLogs).not.toContain("secret-password");
    expect(serializedLogs).not.toContain("jordan@acme.io");
  });

  it("7. renders offline fallback and database-ready states cleanly for UI persistence and lead components", () => {
    const offlineSavedHtml = renderToStaticMarkup(
      <SavedWorkloadsPanel
        databaseConfigured={false}
        activeWorkload={DEFAULT_WORKLOAD_INPUT}
        hasDraftValidationIssues={false}
        onLoadProfile={() => {}}
      />,
    );
    expect(offlineSavedHtml).toContain("Local Fallback Only");
    expect(offlineSavedHtml).toContain("DATABASE_URL");

    const readyLeadHtml = renderToStaticMarkup(
      <LeadCaptureCard databaseConfigured={true} />,
    );
    expect(readyLeadHtml).toContain("Database Ready");
    expect(readyLeadHtml).toContain("Submit Review Request");
  });

  it("8. enforces consistent workEmail syntax and typo-TLD / typo-provider rejection on both schema and POST /api/leads", async () => {
    const validEmails = [
      "alex@company.com",
      "test@gmail.com",
      "First.Last+team@sub.acme.co.uk",
      "ops@northstar.ai",
      "founder@custom-saas-domain.dev",
    ];
    for (const email of validEmails) {
      const res = leadCaptureRequestSchema.safeParse({
        name: "Alex Rivera",
        workEmail: email,
        company: "Northstar AI",
      });
      expect(res.success).toBe(true);
    }

    const invalidEmails = [
      "test@gmail.con",
      "test@gmai.cob",
      "test@gmai.cod",
      "test@gmai.com",
      "test@gmial.com",
      "test@yaho.com",
      "test@hotmal.com",
      "ops@company.cim",
      "ops@company.co.n",
      "ops@company.cmo",
      "ops@company.ocm",
      "ops@company.comm",
      "test@",
      "@company.com",
      "test@localhost",
      "test..user@company.com",
      "test@.com",
      "test@company.123",
      "plainaddress",
    ];

    for (const badEmail of invalidEmails) {
      const schemaResult = leadCaptureRequestSchema.safeParse({
        name: "Alex Rivera",
        workEmail: badEmail,
        company: "Northstar AI",
      });
      expect(schemaResult.success).toBe(false);

      const apiRes = await postLead(
        new Request("http://localhost:3000/api/leads", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: "Alex Rivera",
            workEmail: badEmail,
            company: "Northstar AI",
          }),
        }),
      );
      expect(apiRes.status).toBe(400);
      const apiJson = (await apiRes.json()) as {
        code: string;
        issues?: Array<{ field: string; message: string }>;
      };
      expect(apiJson.code).toBe("VALIDATION_ERROR");
      expect(apiJson.issues?.some((i) => i.field === "workEmail")).toBe(true);
    }

    expect(mockQuery).not.toHaveBeenCalled();
  });
});
