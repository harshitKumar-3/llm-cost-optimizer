# Test Suite & Verification Evidence (`TESTS.md`)

This document summarizes the automated Vitest test suite, GitHub Actions CI verification, and production smoke-test results for **LLM Cost Optimizer**.

---

## 1. Automated Vitest Suites (`10` Files, `75` Passing Tests)

All automated tests run deterministically via `npm test` (`vitest run`) using mocked Gemini, Resend, and Neon boundaries so CI and local test runs never incur paid API calls or mutate production data.

| Test File | Tests | Key Coverage |
| :--- | :---: | :--- |
| [`tests/model-registry.test.ts`](tests/model-registry.test.ts) | 6 | Verifies every registered model has an official source URL and verification date, non-negative prices, `unavailable` (`null`) pricing never treated as `$0`, valid provider/model pairs, exclusion of `deprecated`/`unavailable` models from recommendations, and separation of DeepSeek peak/off-peak & Together AI FP8/FP4 variants. |
| [`tests/cost-engine.test.ts`](tests/cost-engine.test.ts) | 16 | Verifies baseline `BigInt` picodollar calculations, prompt caching, Batch API discounts, `20%` committed-capacity assumption, combined optimization **without double-counting** (including `100%` caching + `100%` batch), missing/unavailable baseline pricing, unsupported caching/batch, zero-output-token workloads, no-savings scenarios, Anthropic cache-write withholding, DeepSeek peak-rate estimation, and Gemini date-aware introductory pricing. |
| [`tests/intake-schema.test.ts`](tests/intake-schema.test.ts) | 7 | Verifies workload Zod validation, required fields, numeric boundaries (`monthlyRequests`, `avgInputTokens`, `avgOutputTokens`), `0–100%` share constraints, and rejection of invalid provider/model combinations. |
| [`tests/ai-intake.test.tsx`](tests/ai-intake.test.tsx) | 11 | Verifies structured Gemini extraction, `explicit` / `inferred` / `missing` field provenance, malformed JSON handling, schema-invalid output rejection, unknown/mismatched model flagging, missing `GEMINI_API_KEY` handling, `>4000` char rejection, one-time HTTP `503` fallback (`gemini-3.5-flash-lite` → `gemini-3.8-flash`), non-`503` error passthrough (`400`/`401`/`403`/`429`), and preservation of the manual form fallback. |
| [`tests/workload-storage.test.ts`](tests/workload-storage.test.ts) | 3 | Verifies browser `localStorage` persistence, safe handling of corrupted/outdated JSON payloads, and reset/clear behavior. |
| [`tests/persistence-and-leads.test.tsx`](tests/persistence-and-leads.test.tsx) | 7 | Verifies Neon workload save/list/get/delete validation, session isolation, missing `DATABASE_URL` and DB failure handling, and lead input validation, sanitization, and duplicate-email protection without returning PII. |
| [`tests/phase9-security-and-email.test.ts`](tests/phase9-security-and-email.test.ts) | 8 | Verifies persistent Neon rate limiting on `/api/intake` and `/api/leads` (`HTTP 429` + `Retry-After`), `$5.00/day` AI spend cap enforcement, concurrency-safe reservation & failure release, fail-closed behavior when usage tracking is unavailable, `4000`-char prompt enforcement, Resend email delivery when configured, and guaranteed lead persistence even when email delivery fails. |
| [`tests/dashboard-integration.test.tsx`](tests/dashboard-integration.test.tsx) | 5 | Verifies live `optimizeWorkloadCost` integration, USD formatting, unavailable baseline state (never `$0` savings), chart series generation (`buildSpendComparisonChartData`, `buildLeverSavingsChartData`), and React component rendering. |
| [`tests/share-url.test.ts`](tests/share-url.test.ts) | 5 | Verifies PII-free shareable workload URL encoding/decoding, restored deterministic calculations, stripping of email/company/name/session fields, malformed/oversized URL rejection, and empty query fallback. |
| [`tests/portfolio-and-og.test.ts`](tests/portfolio-and-og.test.ts) | 4 | Verifies multi-line workload portfolio aggregation without double-counting, mixed available/unavailable lines, `GET /api/og` `HTTP 200 image/png` responses (valid, empty, invalid), and PII-free dynamic Open Graph / Twitter metadata. |

**Latest Local Command Results (on `5dcc2c7`):**
- `npm run lint` (`eslint .`): **PASS**
- `npm run typecheck` (`tsc --noEmit`): **PASS**
- `npm test` (`vitest run`): **PASS** (`10` files, `75` tests passed)
- `npm run build` (`next build`): **PASS**

---

## 2. GitHub Actions CI Verification

- **Workflow:** [`.github/workflows/ci.yml`](.github/workflows/ci.yml) (`Node.js 22`, `npm ci`, `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build`)
- **Verified Run (`5dcc2c7`):** **PASS** (`conclusion: "success"`) — [GitHub Actions Run `51391937164`](https://github.com/harshitKumar-3/llm-cost-optimizer/actions/runs/51391937164/job/158788548620)

---

## 3. Production Smoke-Test Results (`https://llm-cost-optimizer-taupe.vercel.app`)

Verified in a live browser and via HTTP against commit `5dcc2c7`:

- **Health Endpoint (`GET /api/health`):** **PASS** (`HTTP 200`, `{"status":"ok","app":"llm-cost-optimizer","services":{"databaseConfigured":true,"resendConfigured":false,"aiIntakeConfigured":true}}`).
- **Responsive Layout (`1440x900` Desktop & `390x844` Mobile):** **PASS** — `0` horizontal overflow, clean header badges (`24 Models` on mobile), horizontal lever-savings chart (`Downgrade`, `Caching`, `Batch`, `Committed*`), and non-overlapping `Save Workload Profiles` controls.
- **Lead Capture Form (`#lead-capture`):** **PASS** — All inputs blank (`""`) with clean placeholders (`"Your full name"`, `"name@company-domain.com"`, `"Your organization or team"`); zero fake sample strings (`Alex Rivera`, `alex@company.com`, `Northstar AI`) present in DOM or HTML.
- **Neon Workload CRUD & Session Persistence:** **PASS** — Saved synthetic profile `Prod Smoke Test Profile` (`123,456` req/mo, `900` input, `200` output), verified persistence across `page.reload()`, restored inputs via `Load`, and deleted via `Delete` → `Confirm Delete` (`DELETE /api/workloads` `HTTP 200`, `0` test records left).
- **AI Intake Client-Side Validation:** **PASS** — Empty (`""`), short (`"hi"`), and oversized (`4050` chars) inputs displayed validation errors with `0` requests sent to `/api/intake`.

### Production Flows Intentionally Not Tested
- **Live `/api/intake` Gemini Extraction:** Intentionally not triggered during production smoke testing to avoid consuming live free-tier Gemini quota unnecessarily (covered by mocked tests in `tests/ai-intake.test.tsx` and `tests/phase9-security-and-email.test.ts`).
- **Live `/api/leads` Submission & Resend Email Delivery:** Intentionally not triggered on production to avoid inserting fake leads into Neon or sending test emails (`resendConfigured` is `false` in production; covered by mocked tests in `tests/persistence-and-leads.test.tsx` and `tests/phase9-security-and-email.test.ts`).
