import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_NATURAL_LANGUAGE_PROMPT_LENGTH } from "@/lib/ai/intake-schema";
import { getAiDailyBudgetConfig } from "@/lib/env";

const { mockQuery, mockGenerateContent, mockSendEmail } = vi.hoisted(() => ({
  mockQuery: vi.fn<
    (queryText: string, params?: unknown[]) => Promise<Record<string, unknown>[]>
  >(),
  mockGenerateContent: vi.fn(),
  mockSendEmail: vi.fn(),
}));

vi.mock("@neondatabase/serverless", () => ({
  neon: vi.fn(() => {
    const fn = async () => [];
    fn.query = mockQuery;
    return fn;
  }),
}));

vi.mock("@google/genai", () => {
  class MockApiError extends Error {
    status: number;
    constructor(opts: { status: number; message: string }) {
      super(opts.message);
      this.status = opts.status;
      this.name = "ApiError";
    }
  }
  class MockGoogleGenAI {
    models = {
      generateContent: mockGenerateContent,
    };
  }
  return {
    ApiError: MockApiError,
    GoogleGenAI: MockGoogleGenAI,
  };
});

vi.mock("resend", () => ({
  Resend: class MockResend {
    emails = {
      send: mockSendEmail,
    };
  },
}));

import { POST as postIntake } from "@/app/api/intake/route";
import { POST as postLead } from "@/app/api/leads/route";
import {
  computeActualAiSpendMicroUsd,
  estimateMaxIntakeCostMicroUsd,
  reserveDailyAiBudget,
} from "@/lib/db/ai-usage-repository";
import { resolveHashedRateLimitClientKey } from "@/lib/db/rate-limiter";
import { sendLeadNotificationEmails } from "@/lib/email/lead-notifications";

const VALID_GEMINI_EXTRACTION_JSON = JSON.stringify({
  fields: {
    currentProvider: { value: "openai", source: "explicit" },
    currentModelId: { value: "gpt-5.4", source: "explicit" },
    monthlyRequests: { value: 50_000, source: "explicit" },
    avgInputTokens: { value: 1_000, source: "explicit" },
    avgOutputTokens: { value: 250, source: "explicit" },
    taskType: { value: "chat", source: "explicit" },
    qualityRequirement: { value: "balanced", source: "explicit" },
    repeatedPrefixSharePercent: { value: 20, source: "explicit" },
    batchEligibleSharePercent: { value: 10, source: "explicit" },
  },
  clarificationQuestions: [],
});

describe("Phase 9: Resend notifications, persistent rate limiting, and $5 daily AI cap", () => {
  const envBackup = {
    DATABASE_URL: process.env.DATABASE_URL,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    RESEND_FROM_EMAIL: process.env.RESEND_FROM_EMAIL,
    RESEND_OWNER_EMAIL: process.env.RESEND_OWNER_EMAIL,
    RATE_LIMIT_INTAKE_MAX: process.env.RATE_LIMIT_INTAKE_MAX,
    RATE_LIMIT_LEADS_MAX: process.env.RATE_LIMIT_LEADS_MAX,
    AI_DAILY_SPEND_CAP_USD: process.env.AI_DAILY_SPEND_CAP_USD,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.DATABASE_URL =
      "postgres://test:mock-secret@ep-mock.neon.tech/neondb?sslmode=require";
    process.env.GEMINI_API_KEY = "AIzaSy-mock-phase9-test-key";
    process.env.RESEND_API_KEY = "re_mock_phase9_key_123456";
    process.env.RESEND_FROM_EMAIL = "noreply@verified.example.com";
    process.env.RESEND_OWNER_EMAIL = "owner@verified.example.com";
    process.env.RATE_LIMIT_INTAKE_MAX = "2";
    process.env.RATE_LIMIT_LEADS_MAX = "2";
    process.env.AI_DAILY_SPEND_CAP_USD = "5.00";
  });

  afterEach(() => {
    for (const [k, v] of Object.entries(envBackup)) {
      if (v === undefined) {
        delete process.env[k];
      } else {
        process.env[k] = v;
      }
    }
    vi.restoreAllMocks();
  });

  it("1 & 3. enforces persistent rate limiting on /api/intake and returns HTTP 429 with Retry-After", async () => {
    let intakeBucketCount = 0;

    mockQuery.mockImplementation(async (sql) => {
      if (sql.includes("INSERT INTO api_rate_limits")) {
        if (intakeBucketCount >= 2) {
          return [];
        }
        intakeBucketCount += 1;
        return [{ request_count: intakeBucketCount, expires_at: new Date().toISOString() }];
      }
      if (sql.includes("INSERT INTO ai_daily_usage")) {
        return [];
      }
      if (sql.includes("WITH reserved AS")) {
        return [{ reservation_id: "44444444-4444-4444-8444-444444444444" }];
      }
      if (sql.includes("WITH settled_res AS")) {
        return [{ usage_date: "2026-12-23" }];
      }
      return [];
    });

    mockGenerateContent.mockResolvedValue({
      text: VALID_GEMINI_EXTRACTION_JSON,
      usageMetadata: {
        promptTokenCount: 900,
        candidatesTokenCount: 220,
      },
    });

    const makeIntakeReq = () =>
      new Request("http://localhost:3000/api/intake", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-real-ip": "203.0.113.42",
        },
        body: JSON.stringify({
          prompt: "We run 50,000 customer chat requests monthly using OpenAI GPT-5.4.",
        }),
      });

    const res1 = await postIntake(makeIntakeReq());
    const res2 = await postIntake(makeIntakeReq());
    const res3 = await postIntake(makeIntakeReq());

    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);
    expect(res3.status).toBe(429);

    const retryAfter = Number(res3.headers.get("Retry-After"));
    expect(Number.isFinite(retryAfter)).toBe(true);
    expect(retryAfter).toBeGreaterThanOrEqual(1);

    const body3 = (await res3.json()) as { code: string; retryAfterSeconds: number };
    expect(body3.code).toBe("RATE_LIMITED");
    expect(body3.retryAfterSeconds).toBe(retryAfter);
    // 3rd request was rate-limited BEFORE calling Gemini
    expect(mockGenerateContent).toHaveBeenCalledTimes(2);
  });

  it("2 & 3. enforces persistent rate limiting on /api/leads with HTTP 429 and Retry-After while ignoring spoofed IPs", async () => {
    const spoofedKey = resolveHashedRateLimitClientKey(
      new Request("http://localhost:3000/api/leads", {
        headers: { "x-real-ip": "not-an-ip; DROP TABLE captured_leads" },
      }),
      "leads",
      "salt",
    );
    const fallbackKey = resolveHashedRateLimitClientKey(
      new Request("http://localhost:3000/api/leads"),
      "leads",
      "salt",
    );
    // Invalid IP headers must never become distinct arbitrary buckets or reach raw SQL
    expect(spoofedKey).toBe(fallbackKey);

    let leadsCount = 0;
    let leadSeq = 0;
    mockQuery.mockImplementation(async (sql) => {
      if (sql.includes("INSERT INTO api_rate_limits")) {
        if (leadsCount >= 2) {
          return [];
        }
        leadsCount += 1;
        return [{ request_count: leadsCount, expires_at: new Date().toISOString() }];
      }
      if (sql.includes("INSERT INTO captured_leads")) {
        leadSeq += 1;
        return [
          {
            id: `55555555-5555-4555-8555-55555555555${leadSeq}`,
            created_at: "2026-12-23T12:00:00.000Z",
          },
        ];
      }
      return [];
    });

    mockSendEmail.mockResolvedValue({ data: { id: "email_ok" }, error: null });

    const makeLeadReq = (idx: number) =>
      new Request("http://localhost:3000/api/leads", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-real-ip": "198.51.100.77",
        },
        body: JSON.stringify({
          name: `Test Contact ${idx}`,
          workEmail: `qa${idx}@example.invalid`,
          company: "Example Co",
        }),
      });

    expect((await postLead(makeLeadReq(1))).status).toBe(201);
    expect((await postLead(makeLeadReq(2))).status).toBe(201);

    const third = await postLead(makeLeadReq(3));
    expect(third.status).toBe(429);
    const retryAfter = Number(third.headers.get("Retry-After"));
    expect(retryAfter).toBeGreaterThanOrEqual(1);
    expect((await third.json()).code).toBe("RATE_LIMITED");
  });

  it("4. clamps daily AI spend cap strictly <= $5/day and enforces DAILY_AI_CAP_REACHED (429)", async () => {
    process.env.AI_DAILY_SPEND_CAP_USD = "99.00";
    expect(getAiDailyBudgetConfig().dailyCapMicroUsd).toBe(5_000_000);

    mockQuery.mockImplementation(async (sql) => {
      if (sql.includes("INSERT INTO api_rate_limits")) {
        return [{ request_count: 1, expires_at: new Date().toISOString() }];
      }
      if (sql.includes("INSERT INTO ai_daily_usage")) {
        return [];
      }
      if (sql.includes("WITH reserved AS")) {
        // Empty result simulates atomic WHERE (reserved + settled + est <= cap) rejecting request
        return [];
      }
      return [];
    });

    const cappedRes = await postIntake(
      new Request("http://localhost:3000/api/intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: "We run 100,000 classification calls monthly using GPT-6 Luna.",
        }),
      }),
    );

    expect(cappedRes.status).toBe(429);
    expect(Number(cappedRes.headers.get("Retry-After"))).toBeGreaterThan(0);
    const body = (await cappedRes.json()) as { code: string; message: string };
    expect(body.code).toBe("DAILY_AI_CAP_REACHED");
    expect(body.message).toContain("$5.00");
    expect(mockGenerateContent).not.toHaveBeenCalled();
  });

  it("5. prevents concurrent AI reservations from exceeding the daily cap and releases failed calls cleanly", async () => {
    // Simulate shared serialized Postgres row lock in memory with a $5.00 cap ($5,000,000 micro-USD)
    // and each reservation requesting $2,000,000 ($2.00): at most 2 concurrent requests may pass ($4.00 <= $5.00).
    let reservedMicro = 0;
    const settledMicro = 0;
    let activeRes = 0;
    const capMicro = 5_000_000;
    const atomicSql = {
      query: vi.fn(async (sql: string, params: unknown[] = []) => {
        if (sql.includes("INSERT INTO ai_daily_usage")) {
          return [];
        }
        if (sql.includes("WITH reserved AS")) {
          const est = Number(params[1]);
          const paramCap = Math.min(capMicro, Number(params[2]));
          if (reservedMicro + settledMicro + est <= paramCap) {
            reservedMicro += est;
            activeRes += 1;
            return [{ reservation_id: String(params[4]) }];
          }
          return [];
        }
        if (sql.includes("WITH released_res AS")) {
          reservedMicro = 0;
          activeRes = Math.max(0, activeRes - 1);
          return [{ usage_date: "2026-12-23" }];
        }
        return [];
      }),
    };

    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        reserveDailyAiBudget({
          modelId: "gemini-3.5-flash-lite",
          estimatedMicroUsd: 2_000_000,
          sqlClient: atomicSql,
        }),
      ),
    );

    const allowed = results.filter((r) => r.ok);
    const rejected = results.filter((r) => !r.ok);
    expect(allowed).toHaveLength(2);
    expect(rejected).toHaveLength(3);
    expect(reservedMicro).toBe(4_000_000);
    expect(reservedMicro + settledMicro).toBeLessThanOrEqual(capMicro);

    // Failed Gemini request releases reservation cleanly instead of consuming daily budget
    let releaseCalled = false;
    mockQuery.mockImplementation(async (sql) => {
      if (sql.includes("INSERT INTO api_rate_limits")) {
        return [{ request_count: 1, expires_at: new Date().toISOString() }];
      }
      if (sql.includes("INSERT INTO ai_daily_usage")) {
        return [];
      }
      if (sql.includes("WITH reserved AS")) {
        return [{ reservation_id: "66666666-6666-4666-8666-666666666666" }];
      }
      if (sql.includes("WITH released_res AS")) {
        releaseCalled = true;
        return [{ usage_date: "2026-12-23" }];
      }
      return [];
    });

    mockGenerateContent.mockRejectedValueOnce(new Error("Upstream 400 error"));
    const failedRes = await postIntake(
      new Request("http://localhost:3000/api/intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: "We run 50,000 requests monthly on GPT-5.4.",
        }),
      }),
    );
    expect(failedRes.status).toBe(502);
    expect(releaseCalled).toBe(true);

    // Sanity check usage estimation math
    const maxCost = estimateMaxIntakeCostMicroUsd({
      promptLengthChars: 500,
      primaryModelId: "gemini-3.5-flash-lite",
      fallbackModelId: "gemini-3.8-flash",
    });
    expect(maxCost).toBeGreaterThan(1_000);
    const actual = computeActualAiSpendMicroUsd(
      [{ modelId: "gemini-3.5-flash-lite", inputTokens: 1_000, outputTokens: 200 }],
      500,
      "gemini-3.5-flash-lite",
    );
    expect(actual.actualMicroUsd).toBeGreaterThan(0);
    expect(actual.totalInputTokens).toBe(1_000);
  });

  it("6. fails safely (503) without calling Gemini when usage tracking or DB is unavailable", async () => {
    delete process.env.DATABASE_URL;

    const missingDbRes = await postIntake(
      new Request("http://localhost:3000/api/intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: "We run 50,000 requests per month using GPT-5.4.",
        }),
      }),
    );
    expect(missingDbRes.status).toBe(503);
    expect(mockGenerateContent).not.toHaveBeenCalled();

    process.env.DATABASE_URL =
      "postgres://test:mock-secret@ep-mock.neon.tech/neondb?sslmode=require";
    mockQuery.mockRejectedValue(new Error("connect ETIMEDOUT mock-db"));
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const dbDownRes = await postIntake(
      new Request("http://localhost:3000/api/intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: "We run 50,000 requests per month using GPT-5.4.",
        }),
      }),
    );
    expect(dbDownRes.status).toBe(503);
    expect(mockGenerateContent).not.toHaveBeenCalled();
    expect(JSON.stringify(consoleSpy.mock.calls)).not.toContain("mock-secret");
  });

  it("7 & 8. preserves saved Neon lead even when Resend delivery fails or throws, without claiming email sent", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    mockQuery.mockImplementation(async (sql) => {
      if (sql.includes("INSERT INTO api_rate_limits")) {
        return [{ request_count: 1, expires_at: new Date().toISOString() }];
      }
      if (sql.includes("INSERT INTO captured_leads")) {
        return [
          {
            id: "77777777-7777-4777-8777-777777777777",
            created_at: "2026-12-23T12:00:00.000Z",
          },
        ];
      }
      return [];
    });

    mockSendEmail.mockRejectedValue(
      new Error("Resend failed for re_mock_phase9_key_123456 alice@example.invalid"),
    );

    const res = await postLead(
      new Request("http://localhost:3000/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Alice <script>Tester</script>",
          workEmail: "alice@example.invalid",
          company: "Test Org",
          message: "Preserve DB row if email throws.",
        }),
      }),
    );

    expect(res.status).toBe(201);
    const body = (await res.json()) as {
      status: string;
      message: string;
      emailNotifications: {
        confirmationSent: boolean;
        ownerNotified: boolean;
      };
    };
    expect(body.status).toBe("submitted");
    expect(body.emailNotifications.confirmationSent).toBe(false);
    expect(body.emailNotifications.ownerNotified).toBe(false);
    expect(body.message).not.toMatch(/confirmation email has been sent/i);

    // Ensure secret keys & user emails were scrubbed from logs
    const logText = JSON.stringify(consoleSpy.mock.calls);
    expect(logText).not.toContain("re_mock_phase9_key_123456");
    expect(logText).not.toContain("alice@example.invalid");
  });

  it("9. sends both confirmation and owner emails via Resend when verified sender and owner recipient are configured", async () => {
    const mockLogger = { error: vi.fn() };
    const sentPayloads: Array<Record<string, unknown>> = [];

    const outcome = await sendLeadNotificationEmails(
      {
        name: "Sam <Admin>",
        workEmail: "sam@example.invalid",
        company: "Acme & Co",
        message: "Audit 50M tokens/mo",
      },
      {
        config: {
          apiKey: "re_test_123",
          fromEmail: "noreply@verified.example.com",
          ownerEmail: "owner@verified.example.com",
        },
        clientFactory: () => ({
          emails: {
            send: async (payload) => {
              sentPayloads.push(payload);
              return {
                data: { id: `msg_${sentPayloads.length}` },
                error: null,
              };
            },
          },
        }),
        logger: mockLogger,
      },
    );

    expect(outcome).toEqual({
      configured: true,
      userConfirmationSent: true,
      ownerNotificationSent: true,
    });
    expect(sentPayloads).toHaveLength(2);
    expect(sentPayloads[0]?.to).toEqual(["sam@example.invalid"]);
    expect(sentPayloads[0]?.from).toBe("noreply@verified.example.com");
    expect(String(sentPayloads[0]?.html)).toContain("Sam &lt;Admin&gt;");
    expect(sentPayloads[1]?.to).toEqual(["owner@verified.example.com"]);
    expect(sentPayloads[1]?.replyTo).toBe("sam@example.invalid");
    expect(mockLogger.error).not.toHaveBeenCalled();
  });

  it("10. still rejects prompts longer than 4000 characters with HTTP 400 before rate-limit, budget, or Gemini calls", async () => {
    const tooLongPrompt = "x".repeat(MAX_NATURAL_LANGUAGE_PROMPT_LENGTH + 1);
    const res = await postIntake(
      new Request("http://localhost:3000/api/intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: tooLongPrompt }),
      }),
    );

    expect(res.status).toBe(400);
    expect((await res.json()).code).toBe("INVALID_INPUT");
    expect(mockQuery).not.toHaveBeenCalled();
    expect(mockGenerateContent).not.toHaveBeenCalled();
  });
});
