import { describe, expect, it } from "vitest";
import { optimizeWorkloadCost } from "@/lib/cost-engine";
import {
  buildShareableWorkloadUrl,
  MAX_SHARE_QUERY_LENGTH,
  parseSharedWorkloadFromSearch,
} from "@/lib/storage/share-url";
import type { WorkloadInput } from "@/types";

describe("Shareable PII-free workload URLs", () => {
  const sampleWorkload: WorkloadInput = {
    currentProvider: "openai",
    currentModelId: "gpt-5.4",
    monthlyRequests: 200_000,
    avgInputTokens: 1_500,
    avgOutputTokens: 300,
    taskType: "chat",
    qualityRequirement: "balanced",
    repeatedPrefixSharePercent: 40,
    batchEligibleSharePercent: 20,
  };

  it("1. encodes and decodes a valid workload and reproduces identical deterministic calculations", () => {
    const shareUrl = buildShareableWorkloadUrl(
      sampleWorkload,
      "https://llm-cost-optimizer-taupe.vercel.app",
    );
    const parsedUrl = new URL(shareUrl);
    const decoded = parseSharedWorkloadFromSearch(parsedUrl.search);

    expect(decoded.status).toBe("ok");
    if (decoded.status === "ok") {
      expect(decoded.workload).toEqual(sampleWorkload);
      const originalAnalysis = optimizeWorkloadCost(sampleWorkload);
      const restoredAnalysis = optimizeWorkloadCost(decoded.workload);
      expect(restoredAnalysis.currentMonthlySpendUsd).toBe(
        originalAnalysis.currentMonthlySpendUsd,
      );
      expect(restoredAnalysis.optimizedMonthlySpendUsd).toBe(
        originalAnalysis.optimizedMonthlySpendUsd,
      );
      expect(restoredAnalysis.monthlySavingsUsd).toBe(
        originalAnalysis.monthlySavingsUsd,
      );
    }
  });

  it("2. strips all PII fields and never includes email, company, name, session, or profile names", () => {
    const workloadWithExtraPii = {
      ...sampleWorkload,
      name: "Alex Rivera",
      email: "alex@company.com",
      workEmail: "alex@company.com",
      company: "Northstar AI",
      profileName: "Secret Internal Q4 Profile",
      sessionId: "11111111-1111-4111-8111-111111111111",
    } as WorkloadInput;

    const shareUrl = buildShareableWorkloadUrl(
      workloadWithExtraPii,
      "https://llm-cost-optimizer-taupe.vercel.app",
    );

    expect(shareUrl).not.toContain("Alex");
    expect(shareUrl).not.toContain("alex@company.com");
    expect(shareUrl).not.toContain("Northstar");
    expect(shareUrl).not.toContain("Secret");
    expect(shareUrl).not.toContain("11111111");

    const decoded = parseSharedWorkloadFromSearch(
      `${new URL(shareUrl).search}&email=leak@example.com&company=SecretCo`,
    );
    expect(decoded.status).toBe("ok");
    if (decoded.status === "ok") {
      expect(Object.keys(decoded.workload).sort()).toEqual(
        Object.keys(sampleWorkload).sort(),
      );
    }
  });

  it("3. rejects malformed parameters and invalid provider/model pairs gracefully", () => {
    const mismatched = parseSharedWorkloadFromSearch(
      "?share=1&provider=openai&model=claude-opus-5-6&requests=10000&inputTokens=500&outputTokens=100&task=chat&quality=balanced&prefixPct=0&batchPct=0",
    );
    expect(mismatched.status).toBe("invalid");

    const negative = parseSharedWorkloadFromSearch(
      "?share=1&provider=openai&model=gpt-5.4&requests=-10&inputTokens=500&outputTokens=100&task=chat&quality=balanced&prefixPct=0&batchPct=0",
    );
    expect(negative.status).toBe("invalid");

    const partial = parseSharedWorkloadFromSearch("?share=1&provider=openai");
    expect(partial.status).toBe("invalid");
  });

  it("4. rejects oversized share URLs above MAX_SHARE_QUERY_LENGTH", () => {
    const oversized = `?share=1&provider=openai&model=gpt-5.4&pad=${"a".repeat(
      MAX_SHARE_QUERY_LENGTH + 50,
    )}`;
    const result = parseSharedWorkloadFromSearch(oversized);
    expect(result.status).toBe("invalid");
    if (result.status === "invalid") {
      expect(result.reason).toContain("maximum allowed length");
    }
  });

  it("5. returns status 'none' when no share parameters are present", () => {
    expect(parseSharedWorkloadFromSearch("")).toEqual({ status: "none" });
    expect(parseSharedWorkloadFromSearch("?utm_source=github")).toEqual({
      status: "none",
    });
  });
});
