# Development Log (`DEVLOG.md`)

This engineering development log records the implementation milestones, architectural decisions, debugging fixes, verification checks, and deployment progression for **LLM Cost Optimizer** ([Live App](https://llm-cost-optimizer-taupe.vercel.app) · [GitHub](https://github.com/harshitKumar-3/llm-cost-optimizer)).

> **History Note:** Git commits in this repository span **4 distinct calendar dates** (`2026-12-23`, `2026-12-24`, `2026-12-25`, and `2026-12-26`) across 16 commits prior to adding this file. No commits have been backdated or fabricated; see [`BUILD_LOG.md`](BUILD_LOG.md) for the milestone breakdown and commit table.

---

## Chronological Engineering Log

### 2026-12-23 — Core Application, Live Browser Audit & Performance Optimization
**Commits:** `99e2840`, `5dcc2c7`, `8669f02`, `2c8d754`

- **Foundation & Deterministic Engine (`99e2840`):**
  - Initialized Next.js App Router with strict TypeScript, Tailwind CSS v4, ESLint 9, Zod, Recharts, and Vitest.
  - Built the six-provider model registry (`OpenAI`, `Anthropic`, `Google Gemini`, `Mistral`, `DeepSeek`, `Together AI`) with explicit `active`, `preview`, `deprecated`, and `unavailable` lifecycle states so unavailable or deprecated models are never treated as zero-cost or recommended.
  - Implemented `BigInt` picodollar (`1e-12 USD`) arithmetic in `src/lib/cost-engine/calculator.ts` with mutually exclusive token buckets (`cached` → `batch` → `20%` committed real-time spend) to eliminate floating-point drift and prevent double-counting. Added rate-resolution guards for DeepSeek peak/off-peak windows, Anthropic cache-write withholding, context-length brackets, and Gemini introductory pricing.
  - Integrated server-side plain-English workload intake (`/api/intake`, `src/lib/ai/intake-service.ts`) via `@google/genai`, strict Zod extraction schemas, `explicit` / `inferred` / `missing` field tracking, and manual-form fallback.
  - Added Neon PostgreSQL schema migrations (`001_initial_schema.sql`, `002_rate_limits_and_ai_usage.sql`) for session-scoped workload CRUD (`/api/workloads`, `/api/workloads/[id]`), private lead capture (`/api/leads`), persistent fixed-window rate limiting (`api_rate_limits`), concurrency-safe `$5.00/day` UTC AI budget reservations (`ai_daily_usage`, `ai_usage_reservations`), optional Resend notifications, GitHub Actions CI (`.github/workflows/ci.yml`), and `vercel.json`.
- **Responsive & Layout Audit (`5dcc2c7`):**
  - Audited the live app at `1440px`, `1280px`, `768px`, and `390px` viewports.
  - Fixed overlapping inputs/columns in the saved workloads section, resolved a `390px` mobile header badge CSS clash (`inline-flex` overriding `hidden`), fixed Recharts label collisions, and cleaned up form placeholder text.
- **Documentation & Visual Evidence (`8669f02`):**
  - Added `RETRO.md`, `GTM.md`, `UNIT_ECONOMICS.md`, `TESTS.md`, `BUILD_LOG.md`, `CUSTOMER_CONVERSATIONS.md`, and screenshots under `docs/screenshots/`.
- **Mobile Performance & Accessibility (`2c8d754`):**
  - Dynamically imported `CostCharts` (`ssr: false`) with fixed-height skeletons, deferred `LeadCaptureCard` with `IntersectionObserver`, removed an unnecessary client hydration remount, and fixed accessibility contrast/ARIA diagnostics.
  - Mobile Lighthouse Performance improved from `72` to `90` (`LCP 1.5s`, `CLS 0`), and Accessibility improved from `93` to `100`.

### 2026-12-24 — AI Reliability, Email Validation Hardening & Shareable URLs
**Commits:** `6da6127`, `82316e1`, `c3c9894`, `8ea0372`, `f8502f1`

- **Gemini 503 Resilience (`6da6127`):**
  - Diagnosed upstream `503 UNAVAILABLE` responses during live testing of `gemini-3.5-flash-lite`.
  - Added bounded exponential-backoff retries with jitter, a `15s` request deadline, and a single fallback to `gemini-3.1-flash-lite` while preserving the `$5.00/day` reservation cap and manual-entry fallback.
- **Work Email Typo Validation (`82316e1`, `c3c9894`, `8ea0372`):**
  - Hardened shared Zod email validation across frontend and `POST /api/leads` to reject malformed domains and common typo TLDs/providers (`.con`, `.cob`, `.cod`, `gmai.com`, `gmial.com`, etc.) before any Neon write or Resend call.
- **PII-Free Shareable URLs & Product Docs (`f8502f1`):**
  - Implemented `src/lib/storage/share-url.ts` to encode only the 9 non-PII `WorkloadInput` parameters (`?share=1&...`, `<= 1,024` chars), stripping emails, company names, session cookies, and saved profile names.
  - Added `METRICS.md` and `LANDING_COPY.md`.

### 2026-12-25 — Share UX Polish & Documentation Sync
**Commits:** `218997e`, `8ea5f36`, `017a84f`

- **Share Action Placement (`218997e`):**
  - Repositioned and improved visibility of the `Copy Shareable Link` button inside the Live Cost & Optimization Summary section across desktop and mobile.
- **Demo Video & Architecture Sync (`8ea5f36`, `017a84f`):**
  - Linked the ~10-minute Google Drive walkthrough video in `README.md`.
  - Documented `src/lib/storage/share-url.ts` and PII-stripping boundaries in `ARCHITECTURE.md` and synced `BUILD_LOG.md`.

### 2026-12-26 — Customer Interviews, Multi-Line Portfolios & Dynamic OG Image
**Commits:** `5db1fa3`, `75b088a`, `60ce113`, `cf36039`

- **Customer Discovery (`5db1fa3`, `75b088a`):**
  - Added three customer interviews to `CUSTOMER_CONVERSATIONS.md` and anonymized participants as `Participant 1`, `Participant 2`, and `Participant 3`.
- **Multi-Line Workloads & Dynamic `/api/og` (`60ce113`):**
  - Extended the workspace to support adding, editing, switching, and removing multiple workload lines with independent parameters, per-line optimization breakdowns, portfolio-level cost aggregation, and `localStorage` portfolio persistence without breaking single-workload share URLs or the Neon schema.
  - Updated `/api/og` to render dynamic PNG social preview cards displaying actual calculated savings from validated non-PII share parameters, falling back safely to a generic brand card when parameters are missing or invalid.
- **Final Trade-Offs & Verification Sync (`cf36039`):**
  - Added `5 Key Engineering Trade-Offs` to `README.md`, updated `TESTS.md` to reflect all `10` Vitest files / `75` tests, and updated `BUILD_LOG.md`.

---

## Key Technical Decisions & Debugging Highlights

1. **Deterministic `BigInt` Picodollar Math (`1e-12 USD`):** Prevented floating-point rounding drift across high-volume workloads and isolated each optimization lever into mutually exclusive token buckets.
2. **Fail-Closed Abuse Controls in Neon:** Implemented `api_rate_limits` and `ai_daily_usage` / `ai_usage_reservations` directly in Neon PostgreSQL so rate limits and the `$5.00/day` UTC AI budget survive serverless cold starts without adding Redis.
3. **Bounded Gemini Retries + Fallback:** Handled transient `503` overload errors with bounded jittered retries, a `15s` timeout, and `gemini-3.1-flash-lite` fallback without bypassing daily budget reservations.
4. **Shared Frontend + Backend Validation:** Enforced identical Zod schemas on both client forms and API routes (`/api/workloads`, `/api/leads`, `/api/intake`) so malformed or typo email domains fail before database writes.
5. **PII-Free Sharing & Dynamic OG:** Kept shareable URLs and `/api/og` strictly limited to non-PII workload parameters, ensuring no lead emails, company names, or session identifiers ever leak into URLs or social metadata.

---

## Verification & Deployment Status

- **Automated Checks:** `npm run lint`, `npm run typecheck`, `npm run test` (`10` Vitest files, `75` tests), and `npm run build` run locally and in GitHub Actions CI (`.github/workflows/ci.yml`) on every push to `main`.
- **Production Deployment:** Deployed automatically to Vercel at [https://llm-cost-optimizer-taupe.vercel.app](https://llm-cost-optimizer-taupe.vercel.app).
