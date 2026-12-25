import { describe, expect, it } from "vitest";
import { GET as getDynamicOg } from "@/app/api/og/route";
import { generateMetadata } from "@/app/page";
import { optimizeWorkloadCost } from "@/lib/cost-engine";
import { optimizeWorkloadPortfolio } from "@/lib/cost-engine/portfolio";
import type { WorkloadInput } from "@/types";

describe("Multiple workload lines portfolio aggregation & dynamic OG route", () => {
  const line1: WorkloadInput = {
    currentProvider: "openai",
    currentModelId: "gpt-5.4",
    monthlyRequests: 10_000,
    avgInputTokens: 1_000,
    avgOutputTokens: 300,
    taskType: "classification",
    qualityRequirement: "cost-efficient",
    repeatedPrefixSharePercent: 30,
    batchEligibleSharePercent: 20,
  };

  const line2: WorkloadInput = {
    currentProvider: "anthropic",
    currentModelId: "claude-opus-5-6",
    monthlyRequests: 5_000,
    avgInputTokens: 2_000,
    avgOutputTokens: 500,
    taskType: "coding",
    qualityRequirement: "balanced",
    repeatedPrefixSharePercent: 50,
    batchEligibleSharePercent: 0,
  };

  it("1. aggregates multiple independent workload lines without double-counting", () => {
    const single1 = optimizeWorkloadCost(line1);
    const single2 = optimizeWorkloadCost(line2);
    const portfolio = optimizeWorkloadPortfolio([
      { id: "l1", label: "Workload 1", workload: line1 },
      { id: "l2", label: "Workload 2", workload: line2 },
    ]);

    expect(portfolio.totalLines).toBe(2);
    expect(portfolio.calculatedLines).toBe(2);
    expect(portfolio.unavailableLines).toBe(0);
    expect(portfolio.totalCurrentMonthlySpendUsd).toBeCloseTo(
      (single1.currentMonthlySpendUsd ?? 0) +
        (single2.currentMonthlySpendUsd ?? 0),
      1,
    );
    expect(portfolio.totalOptimizedMonthlySpendUsd).toBeCloseTo(
      (single1.optimizedMonthlySpendUsd ?? 0) +
        (single2.optimizedMonthlySpendUsd ?? 0),
      1,
    );
    expect(portfolio.totalMonthlySavingsUsd).toBeCloseTo(
      (single1.monthlySavingsUsd ?? 0) + (single2.monthlySavingsUsd ?? 0),
      1,
    );
    expect(portfolio.totalAnnualSavingsUsd).toBeCloseTo(
      (portfolio.totalMonthlySavingsUsd ?? 0) * 12,
      1,
    );
  });

  it("2. handles mixed calculated and unavailable-pricing workload lines cleanly", () => {
    const unavailableLine: WorkloadInput = {
      ...line1,
      currentProvider: "together_ai",
      currentModelId: "meta-llama/Llama-4-Scout-17B-16E-Instruct",
    };

    const portfolio = optimizeWorkloadPortfolio([
      { id: "l1", label: "Workload 1", workload: line1 },
      { id: "l2", label: "Unavailable Line", workload: unavailableLine },
    ]);

    expect(portfolio.totalLines).toBe(2);
    expect(portfolio.calculatedLines).toBe(1);
    expect(portfolio.unavailableLines).toBe(1);
    expect(portfolio.totalCurrentMonthlySpendUsd).toBe(70);
  });

  it("3. generates HTTP 200 image/png from GET /api/og for valid, missing, and invalid share params", async () => {
    const validRes = await getDynamicOg(
      new Request(
        "https://llm-cost-optimizer-taupe.vercel.app/api/og?share=1&provider=openai&model=gpt-5.4&requests=10000&inputTokens=1000&outputTokens=300&task=classification&quality=cost-efficient&prefixPct=30&batchPct=20&email=private@company.com",
      ),
    );
    expect(validRes.status).toBe(200);
    expect(validRes.headers.get("content-type")).toContain("image/png");

    const emptyRes = await getDynamicOg(
      new Request("https://llm-cost-optimizer-taupe.vercel.app/api/og"),
    );
    expect(emptyRes.status).toBe(200);
    expect(emptyRes.headers.get("content-type")).toContain("image/png");

    const invalidRes = await getDynamicOg(
      new Request(
        "https://llm-cost-optimizer-taupe.vercel.app/api/og?share=1&provider=openai&model=claude-opus-5-6&requests=-5",
      ),
    );
    expect(invalidRes.status).toBe(200);
    expect(invalidRes.headers.get("content-type")).toContain("image/png");
  });

  it("4. generates PII-free dynamic OpenGraph and Twitter metadata for shared links", async () => {
    const meta = await generateMetadata({
      searchParams: Promise.resolve({
        share: "1",
        provider: "openai",
        model: "gpt-5.4",
        requests: "10000",
        inputTokens: "1000",
        outputTokens: "300",
        task: "classification",
        quality: "cost-efficient",
        prefixPct: "30",
        batchPct: "20",
        email: "hidden@company.com",
        company: "SecretCo",
      }),
    });

    const serialized = JSON.stringify(meta);
    expect(serialized).toContain("/api/og?share=1");
    expect(serialized).toContain("$68.56/mo");
    expect(serialized).toContain("summary_large_image");
    expect(serialized).not.toContain("hidden@company.com");
    expect(serialized).not.toContain("SecretCo");

    const defaultMeta = await generateMetadata({
      searchParams: Promise.resolve({}),
    });
    expect(defaultMeta).toEqual({});
  });
});
