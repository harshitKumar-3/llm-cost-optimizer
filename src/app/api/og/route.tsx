import { ImageResponse } from "next/og";
import { optimizeWorkloadCost } from "@/lib/cost-engine/calculator";
import { parseSharedWorkloadFromSearch } from "@/lib/storage/share-url";
import { formatCompactNumber, formatCurrencyUsd } from "@/lib/utils/format";

export const dynamic = "force-dynamic";

const OG_SIZE = {
  width: 1200,
  height: 630,
};

export async function GET(request: Request) {
  const url = new URL(request.url);
  const parsedShare = parseSharedWorkloadFromSearch(url.search);

  if (parsedShare.status === "ok") {
    const analysis = optimizeWorkloadCost(parsedShare.workload);
    const isCalculated =
      analysis.status === "calculated" &&
      analysis.currentMonthlySpendUsd !== null &&
      analysis.optimizedMonthlySpendUsd !== null &&
      analysis.monthlySavingsUsd !== null;

    const savingsHeadline = isCalculated
      ? `Est. Savings: ${formatCurrencyUsd(analysis.monthlySavingsUsd!)} / mo`
      : "Baseline Pricing Unavailable";

    const savingsSubline = isCalculated
      ? `${analysis.savingsPercent?.toFixed(1) ?? "0.0"}% reduction · ${formatCurrencyUsd(analysis.annualSavingsUsd ?? 0)} / yr`
      : "Verified pricing required before estimating savings";

    return new ImageResponse(
      (
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            background:
              "linear-gradient(135deg, #0f172a 0%, #1e1b4b 55%, #312e81 100%)",
            color: "#f8fafc",
            padding: "56px 72px",
            fontFamily: "sans-serif",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
              <div
                style={{
                  width: "48px",
                  height: "48px",
                  borderRadius: "12px",
                  background: "#4f46e5",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "22px",
                  fontWeight: 700,
                  color: "#ffffff",
                }}
              >
                $
              </div>
              <div
                style={{
                  fontSize: "24px",
                  fontWeight: 600,
                  color: "#c7d2fe",
                }}
              >
                LLM Cost Optimizer · Shared Estimate
              </div>
            </div>
            <div
              style={{
                padding: "8px 16px",
                borderRadius: "9999px",
                background: "rgba(16, 185, 129, 0.16)",
                border: "1px solid rgba(52, 211, 153, 0.4)",
                fontSize: "18px",
                fontWeight: 600,
                color: "#6ee7b7",
              }}
            >
              Non-PII Workload
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div
              style={{
                fontSize: "24px",
                color: "#cbd5e1",
              }}
            >
              {`${analysis.baseline.providerName} · ${analysis.baseline.displayName} · ${formatCompactNumber(parsedShare.workload.monthlyRequests)} req/mo`}
            </div>
            <div
              style={{
                fontSize: "60px",
                fontWeight: 700,
                lineHeight: 1.1,
                letterSpacing: "-0.03em",
                color: "#ffffff",
              }}
            >
              {savingsHeadline}
            </div>
            <div
              style={{
                fontSize: "26px",
                color: "#a5b4fc",
              }}
            >
              {savingsSubline}
            </div>
          </div>

          <div style={{ display: "flex", gap: "20px", flexWrap: "wrap" }}>
            <div
              style={{
                padding: "12px 20px",
                borderRadius: "12px",
                background: "rgba(255, 255, 255, 0.08)",
                border: "1px solid rgba(199, 210, 254, 0.25)",
                fontSize: "20px",
                color: "#e2e8f0",
              }}
            >
              {`Current: ${isCalculated ? formatCurrencyUsd(analysis.currentMonthlySpendUsd!) : "Unavailable"}/mo`}
            </div>
            <div
              style={{
                padding: "12px 20px",
                borderRadius: "12px",
                background: "rgba(255, 255, 255, 0.08)",
                border: "1px solid rgba(199, 210, 254, 0.25)",
                fontSize: "20px",
                color: "#e2e8f0",
              }}
            >
              {`Optimized: ${isCalculated ? formatCurrencyUsd(analysis.optimizedMonthlySpendUsd!) : "Unavailable"}/mo`}
            </div>
            {analysis.bestOption ? (
              <div
                style={{
                  padding: "12px 20px",
                  borderRadius: "12px",
                  background: "rgba(255, 255, 255, 0.08)",
                  border: "1px solid rgba(199, 210, 254, 0.25)",
                  fontSize: "20px",
                  color: "#e2e8f0",
                }}
              >
                {`Best Option: ${analysis.bestOption.displayName}`}
              </div>
            ) : null}
          </div>
        </div>
      ),
      OG_SIZE,
    );
  }

  // Safe fallback card when share parameters are missing or invalid
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background:
            "linear-gradient(135deg, #0f172a 0%, #1e1b4b 55%, #312e81 100%)",
          color: "#f8fafc",
          padding: "64px 72px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
          <div
            style={{
              width: "52px",
              height: "52px",
              borderRadius: "14px",
              background: "#4f46e5",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "24px",
              fontWeight: 700,
              color: "#ffffff",
            }}
          >
            $
          </div>
          <div
            style={{
              fontSize: "26px",
              fontWeight: 600,
              letterSpacing: "-0.02em",
              color: "#c7d2fe",
            }}
          >
            LLM Cost Optimizer
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div
            style={{
              fontSize: "62px",
              fontWeight: 700,
              lineHeight: 1.12,
              letterSpacing: "-0.03em",
              color: "#ffffff",
              maxWidth: "960px",
            }}
          >
            Understand and optimize your LLM spend.
          </div>
          <div
            style={{
              fontSize: "26px",
              lineHeight: 1.4,
              color: "#cbd5e1",
              maxWidth: "920px",
            }}
          >
            Deterministic cross-provider token cost modeling with verified rate
            cards, caching &amp; batch analysis, and plain-English AI intake.
          </div>
        </div>

        <div style={{ display: "flex", gap: "16px", flexWrap: "wrap" }}>
          {[
            "6 Audited Providers",
            "Verified Rate Cards",
            "Caching & Batch Levers",
            "Deterministic Spend Engine",
          ].map((label) => (
            <div
              key={label}
              style={{
                padding: "10px 18px",
                borderRadius: "9999px",
                background: "rgba(255, 255, 255, 0.1)",
                border: "1px solid rgba(199, 210, 254, 0.28)",
                fontSize: "19px",
                fontWeight: 500,
                color: "#e2e8f0",
              }}
            >
              {label}
            </div>
          ))}
        </div>
      </div>
    ),
    OG_SIZE,
  );
}
