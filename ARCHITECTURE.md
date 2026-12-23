# System Architecture & Cost Calculation Engine

## 1. Overview

**LLM Cost Optimizer** is built on Next.js App Router with strict TypeScript, Zod schema validation, an audited official-source model registry, and a deterministic cost calculation engine.

```text
src/
├── app/                     # App Router pages, layouts, and server API routes
├── components/
│   ├── analytics/           # Workload summary & comparison presentation
│   ├── layout/              # Responsive SaaS shell & navigation
│   ├── ui/                  # Reusable UI primitives
│   └── workload/            # Interactive workload form, model details, & catalog
├── lib/
│   ├── ai/                  # Zod intake schemas & future AI extraction boundary
│   ├── cost-engine/         # Deterministic baseline & 4-lever optimization math
│   ├── db/                  # Neon PostgreSQL client & SQL schema definitions
│   ├── email/               # Resend transactional email client boundary
│   ├── models/              # Audited 6-provider model & pricing registry
│   ├── storage/             # Safe browser localStorage draft/submission persistence
│   └── utils/               # Formatting & class-name helpers
└── types/                   # Shared TypeScript interfaces & discriminated unions
```

---

## 2. Deterministic Cost Calculation Flow

All cost calculations live in [`src/lib/cost-engine/calculator.ts`](src/lib/cost-engine/calculator.ts) and use `BigInt` scaled picodollar (`1e-12 USD`) integer arithmetic to avoid floating-point drift and overflow across large token volumes.

### Five-Step Pipeline & Effective Rate Resolution

Before Step 1 runs, `resolveEffectiveModelRates` selects the exact verified rate card applicable to the workload without conflating future, peak, long-context, or regional rates:
- **Date-aware introductory rates (`introductoryPricing`):** Uses active introductory pricing (e.g., `gemini-3.8-flash` through `2026-12-31`) on dates before `standardRateEffectiveDate` (`2027-01-01`), never displaying future pricing as today's active spend while flagging the upcoming rate change.
- **Time-of-day windows (`timeOfDayPricing`):** Defaults DeepSeek workloads (`deepseek-flash`, `deepseek-v4-pro`) to **Peak-rate estimation** (with an explicit `"off_peak"` option for the 50% off-peak UTC discount) and surfaces cache-hit vs. cache-miss assumptions.
- **Prompt-length brackets (`longContextBracket`):** Automatically applies verified long-context rates when `avgInputTokens` exceeds a model's threshold (`>100K` for `claude-haiku-5-5`, `>200K` for `gemini-3.1-pro-preview`, `>272K` for `gpt-5.4` & `gpt-6-luna`), and withholds unverified long-context batch discounts (`gpt-6-luna >272K`).

1. **Baseline Input & Output Cost**
   - `monthlyInputTokens = monthlyRequests × avgInputTokens`
   - `monthlyOutputTokens = monthlyRequests × avgOutputTokens`
   - `inputCost = (monthlyInputTokens / 1,000,000) × effectiveInputPricePerMillion`
   - `outputCost = (monthlyOutputTokens / 1,000,000) × effectiveOutputPricePerMillion`
   - `baselineCost = inputCost + outputCost`
   - If the selected baseline model has `pricing.status === "unavailable"`, the engine returns `status: "baseline_unavailable"` with `null` spend/savings rather than treating missing pricing as `$0.00`.

2. **Model Downgrade Evaluation (Optional Lever A)**
   - Filters `getRecommendedModelsWithVerifiedPricing()`, strictly excluding `deprecated` and `unavailable` models, unverified pricing entries, and candidates whose known `contextWindowTokens < workload.avgInputTokens`.
   - Respects workload `qualityRequirement`:
     - `high` → `["flagship"]`
     - `balanced` → `["flagship", "mid-tier"]`
     - `cost-efficient` → `["flagship", "mid-tier", "small-efficient"]`
   - Only considers alternatives whose standard cost is `<= baselineCost` and whose optimized cost is strictly `< baselineCost`.
   - Labels every alternative as a potential cost-saving option requiring quality/latency validation.

3. **Prompt Caching (Lever B) & Cache-Write Accounting**
   - Applied **only** to `cachedInputTokens = round(monthlyInputTokens × repeatedPrefixSharePercent / 100)`.
   - Requires verified `cachedInputPerMillionUsd < effectiveInputPerMillionUsd`; otherwise caching savings are `0` and an explicit unavailable reason is recorded.
   - When a model imposes cache-write surcharges (`cacheWrite5mPerMillionUsd` `1.25×` or `cacheWrite1hPerMillionUsd` `2.0×`, as on Anthropic Claude), the engine **withholds optimistic read-only caching savings** unless `options.cacheWritePolicy` (`ttl`, `writeShareOfRepeatedPrefixPercent`) is provided so write costs are explicitly deducted (and skips caching if net write + read cost `>=` uncached cost). Hourly cache storage fees (Google Gemini) are disclosed in `pricingAssumptions`.

4. **Batch Processing (Lever C)**
   - Applied **only** to the batch-eligible share of **remaining uncached input tokens** (`uncachedInputTokens = monthlyInputTokens - cachedInputTokens`) and **output tokens**.
   - Requires `batchSupported === true` with verified `batchInputPerMillionUsd` and `batchOutputPerMillionUsd`; unsupported models (e.g., DeepSeek) receive `0` batch savings with an explicit unavailable reason.

5. **Committed Capacity Assumption (Lever D) & Final Rollup**
   - Applies the assignment's **assumed 20% discount** (`isOfficialProviderDiscount: false`) **only** to the remaining undiscounted standard-rate real-time spend (`realtimeUncachedInputTokens` + `realtimeOutputTokens`).
   - Final optimized cost = `cachedInputCost + batchCost + (eligibleRemainingSpend - committedSavings)`.
   - Savings are clamped at `>= 0` (never showing negative savings as positive). Up to `3` valid alternatives are returned sorted by lowest optimized monthly spend, without forcing `3` items when fewer qualify.

---

## 3. How Double-Counting Is Prevented

Token volumes are partitioned into **mutually exclusive buckets**:

- **Input Tokens (`monthlyInputTokens`):**
  1. `cachedInputTokens` (claimed by Prompt Caching in Step 3)
  2. `batchUncachedInputTokens` (batch-eligible % of `monthlyInputTokens - cachedInputTokens`, claimed by Batch Processing in Step 4)
  3. `realtimeUncachedInputTokens` (remaining standard-rate input tokens, eligible for Committed Capacity in Step 5)
  - Invariant: `cachedInputTokens + batchUncachedInputTokens + realtimeUncachedInputTokens === monthlyInputTokens`

- **Output Tokens (`monthlyOutputTokens`):**
  1. `batchOutputTokens` (batch-eligible % of `monthlyOutputTokens`, claimed by Batch Processing in Step 4)
  2. `realtimeOutputTokens` (remaining standard-rate output tokens, eligible for Committed Capacity in Step 5)
  - Invariant: `batchOutputTokens + realtimeOutputTokens === monthlyOutputTokens`

Because each bucket receives at most one token/rate discount lever, even at `100%` repeated-prefix share and `100%` batch-eligible share:
- Prompt caching discounts all input tokens once (`P_cache`).
- Batch processing discounts output tokens once (`P_batch_out`) and applies to `0` uncached input tokens.
- Committed capacity has `$0` remaining standard-rate spend and therefore adds `$0` savings.
- Accounting identity holds: `optimizedMonthlyCostUsd + sum(perLeverSavings) ≈ baselineCostUsd` (for same-model or cheaper-standard-rate models).
