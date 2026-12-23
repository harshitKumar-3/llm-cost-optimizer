# Engineering Retrospective (`RETRO.md`)

## 1. What was the hardest technical problem you solved in the deterministic cost engine, and how did you verify it?

The hardest technical challenge was designing the deterministic cost calculation engine in `src/lib/cost-engine/calculator.ts` so that four optimization levers could operate independently and together without floating-point drift or discount double-counting. Early in the design, it became clear that naive percentage stacking—applying prompt caching, batch discounts, and a 20% committed-capacity assumption sequentially to the same baseline total—would overstate savings and produce misleading numbers at high prefix or batch shares.

To solve this cleanly, we switched all internal math to `BigInt` scaled picodollar (`1e-12 USD`) integer arithmetic and partitioned token volumes into mutually exclusive buckets. Input tokens split into `cachedInputTokens`, `batchUncachedInputTokens`, and `realtimeUncachedInputTokens`, while output tokens split into `batchOutputTokens` and `realtimeOutputTokens`. Each token receives at most one discount lever, and committed capacity applies strictly to the remaining undiscounted real-time spend. We also implemented rate-resolution safeguards (`resolveEffectiveModelRates`) for DeepSeek peak/off-peak windows, Anthropic cache-write surcharges (`1.25×` 5-minute and `2.0×` 1-hour), prompt-length context brackets, and Gemini introductory pricing expiring on `2026-12-31`. Every invariant—including `0` output tokens, `100%` caching plus `100%` batch, and unavailable baseline pricing—is verified across 16 deterministic tests in `tests/cost-engine.test.ts`.

---

## 2. What mistakes or incorrect assumptions surfaced during the official model and pricing audit?

Our initial model catalog contained several lifecycle and pricing assumptions that failed a strict official-source audit. First, we had to avoid assuming that a newer model release automatically deprecates an older version: `gpt-6-luna`, `claude-opus-5-5`, `claude-sonnet-5-5`, and `deepseek-v4-pro` were all verified as active on their providers' official documentation and deprecation pages, whereas `gpt-5.4-nano` and `Qwen/Qwen3.5-397B-A17B` were confirmed deprecated and excluded from recommendations. Second, Together AI's `meta-llama/Llama-4-Maverick-17B-128E-Instruct` and `meta-llama/Llama-4-Scout-17B-16E-Instruct` lacked public serverless per-1M-token rate cards and had to be marked `unavailable` rather than estimated.

We also uncovered subtle pricing rules that simple flat-rate calculators get wrong: Anthropic's cache-read savings cannot be claimed honestly without accounting for `5m`/`1h` cache-write surcharges, DeepSeek's rates split by cache-hit/miss and UTC peak vs. off-peak windows, and `gemini-3.8-flash` has an introductory rate active through `2026-12-31` before increasing on `2027-01-01`. Encoding these rules into `src/lib/models/pricing-registry.ts` and enforcing non-negative, non-zero-fallback invariants in `tests/model-registry.test.ts` prevented fabricated savings from ever reaching the UI.

---

## 3. How did you handle AI intake reliability, rate limits, and spend protection without paid infrastructure?

For the plain-English workload intake (`/api/intake`), we migrated from OpenAI to Google's Gemini Developer API Free Tier (`gemini-3.5-flash-lite`) using the official `@google/genai` SDK. During live testing, intermittent `503 UNAVAILABLE` responses occurred even well below RPM/TPM/RPD limits. Instead of adding aggressive retry loops that could cause request bursts, we implemented a single, targeted one-time fallback to `gemini-3.8-flash` strictly on HTTP `503`, while returning clean error classifications for `400`, `401/403`, `429`, and timeouts (`GEMINI_TIMEOUT_MS`), and keeping the manual workload form 100% functional as a fallback.

To prevent abuse across serverless Vercel instances without introducing paid Redis services, we reused Neon PostgreSQL (`002_rate_limits_and_ai_usage.sql`) for both atomic fixed-window rate limiting (`api_rate_limits`) and a concurrency-safe `$5.00/day` UTC AI budget guard (`ai_daily_usage` and `ai_usage_reservations`). Each AI request reserves estimated micro-USD before calling Gemini and settles actual token usage or releases the reservation afterward, failing safely if the database is unavailable rather than permitting unbounded calls.

---

## 4. What UI and responsive layout bugs were caught only through live browser testing?

Passing unit tests and production builds did not catch three visual issues that only appeared when inspecting the rendered DOM across `1440px`, `1280px`, `768px`, and `390px` viewports. First, the `Save Workload Profiles` card overlapped the `Optimization Breakdown` section on desktop because `<Card id="workload-summary">` used `h-full` inside a dense right column while grid items lacked `min-w-0`. Second, on `390px` mobile, passing `hidden sm:inline-flex` directly onto `<Badge>` caused a CSS specificity clash with the component's base `inline-flex` class, leaving all desktop header badges visible and creating a `128px` horizontal overflow. Third, Recharts X-axis labels in the lever-savings chart collided at narrow card widths, while the spend chart dropped `"Current Spend"` at tighter widths.

Fixing `min-w-0`, wrapping responsive badges in `<span>` elements in `src/components/layout/app-shell.tsx`, unifying footer button heights, and switching the lever-savings chart to `layout="vertical"` horizontal bars in `src/components/analytics/cost-charts.tsx` eliminated all overlaps and horizontal scrolling across all four viewports. Re-testing in the live browser after each edit proved essential because CSS specificity issues and SVG text collisions only manifest in real layout engines.

---

## 5. What would you do differently next time to improve engineering velocity and submission readiness?

Three process improvements stand out from this project. First, I would establish daily incremental Git commits from Day 1 rather than bundling multi-phase work into two large commits (`99e2840` and `5dcc2c7`), which makes code review, rollback, and build-log traceability much cleaner and satisfies multi-day commit-cadence expectations naturally. Second, I would integrate Playwright viewport assertions directly into GitHub Actions CI so responsive regressions like CSS class collisions or Recharts SVG label overlaps are caught automatically before deployment rather than during a late manual audit.

Third, I would schedule genuine customer discovery interviews and capture screenshots alongside a short walkthrough video during feature development instead of leaving them for final submission. On the product side, configuring a verified custom domain in Resend (`RESEND_FROM_EMAIL`), adding optional cache-TTL controls in the UI for Anthropic workloads, and displaying live rate-limit headers cleanly in the client would turn existing backend capabilities into polished end-to-end user-facing features without changing the deterministic core.
