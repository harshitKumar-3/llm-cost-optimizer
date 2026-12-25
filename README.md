# LLM Cost Optimizer

Production-focused Next.js App Router web application for modeling monthly LLM token workloads, comparing official provider rate cards across six providers, computing deterministic multi-lever cost optimizations, extracting plain-English workload descriptions with Google Gemini, and persisting profiles and review requests in Neon PostgreSQL.

**Live Deployment URL:** https://llm-cost-optimizer-taupe.vercel.app  
**GitHub Repository:** https://github.com/harshitKumar-3/llm-cost-optimizer

---

## Key Features

- **Deterministic Cost Calculation Engine:** `BigInt` picodollar (`1e-12 USD`) spend calculations supporting baseline spend, model tier alternatives, prompt caching (including Anthropic `5m` `1.25×` / `1h` `2.0×` cache-write accounting), Batch API discounts, committed-capacity assumptions (`20%` non-stacking), DeepSeek peak/off-peak schedules, date-aware Gemini introductory pricing, and prompt-length context brackets.
- **Audited Multi-Provider Model Catalog:** Covers OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, and Together AI, enforcing explicit status badges (`active`, `preview`, `deprecated`, `unavailable`) and excluding unavailable/unverified models from cost comparisons and savings claims ([PRICING_SOURCES.md](PRICING_SOURCES.md), [MODEL_TIERS.md](MODEL_TIERS.md)).
- **Plain-English AI Workload Intake:** Server-side Google Gemini Developer API integration (`/api/intake`) extracting Zod-validated workload fields with explicit/inferred/missing provenance and one-time HTTP `503` fallback ([PROMPTS.md](PROMPTS.md)).
- **Session-Scoped Neon PostgreSQL Persistence + Browser Fallback:** Saves named workload profiles scoped to an anonymous `HttpOnly` cookie (`llm_optimizer_session`) in Neon PostgreSQL, falling back gracefully to `localStorage` when unconfigured or offline.
- **Abuse Protection & Hard `$5/day` AI Budget Cap:** Atomic Neon-backed rate limiting on `/api/intake` and `/api/leads` plus a concurrency-safe `$5.00/day` UTC Gemini spend reservation system.
- **Private Lead Capture & Optional Resend Notifications:** Persists review requests safely in `captured_leads` (with case-insensitive duplicate protection and zero public read endpoints), followed by optional confirmation and internal owner emails via Resend.
- **Interactive Analytics & Shareable Result URLs:** Recharts spend comparison and per-lever contribution visualizations reflecting live deterministic outputs, plus a **Copy Shareable Link** action encoding strictly non-PII workload parameters in URL query strings.

---

## Technology Stack

- **Framework & Language:** Next.js 16 (App Router), React 19, TypeScript (strict mode)
- **Styling & Charts:** Tailwind CSS v4, Lucide Icons, Recharts
- **Validation:** Zod
- **Database:** Neon PostgreSQL (`@neondatabase/serverless`)
- **AI Extraction:** Google Gen AI SDK (`@google/genai`)
- **Transactional Email:** Resend (`resend`)
- **Quality & Testing:** ESLint 9, TypeScript `tsc --noEmit`, Vitest

---

## Architecture Overview

```text
src/
├── app/
│   ├── api/
│   │   ├── health/            # Safe service configuration status check
│   │   ├── intake/            # Rate-limited + $5/day capped Gemini extraction
│   │   ├── leads/             # Rate-limited private lead capture + Resend hook
│   │   └── workloads/         # Session-scoped Neon CRUD routes
│   ├── icon.svg               # Vector application favicon
│   ├── opengraph-image.tsx    # Dynamic 1200x630 Open Graph social card
│   ├── robots.ts              # Search engine crawl rules (disallows /api/)
│   ├── sitemap.ts             # Public XML sitemap
│   ├── layout.tsx             # Production metadata, Open Graph & Twitter tags
│   └── page.tsx               # Main SaaS workspace & lead capture page
├── components/                # Layout, workload intake, analytics charts, lead form
├── lib/
│   ├── ai/                    # Gemini client, Zod schemas, prompt builders
│   ├── cost-engine/           # Deterministic cost calculator & chart series builders
│   ├── db/                    # Neon client, migrations/, rate limiter, AI cap, repos
│   ├── email/                 # Server-only Resend client & notification sender
│   ├── models/                # Official-source 6-provider pricing registry
│   └── storage/               # Safe browser localStorage fallback persistence
└── types/                     # Shared strict TypeScript definitions
```

---

## Local Setup Instructions

```bash
# 1. Install dependencies
npm install

# 2. Copy the example environment template (never commit .env.local)
cp .env.example .env.local

# 3. Initialize Neon PostgreSQL tables (requires DATABASE_URL in .env.local)
npm run db:init

# 4. Start the local development server
npm run dev
```

Open `http://localhost:3000` in your browser.

---

## Environment Variable Setup

Defined in [.env.example](.env.example). All database, AI, rate-limit, and email secrets are strictly server-only (`DATABASE_URL`, `GEMINI_API_KEY`, `RESEND_API_KEY`, `RATE_LIMIT_SALT`).

| Variable | Required | Scope | Purpose |
| :--- | :--- | :--- | :--- |
| `DATABASE_URL` | Yes *(for persistence, rate limits, AI spend cap & leads)* | Server-only | Neon PostgreSQL pooled connection string (`?sslmode=require`) |
| `GEMINI_API_KEY` | Optional *(required for AI plain-English intake)* | Server-only | Google Gemini Developer API key |
| `GEMINI_MODEL` | Optional *(defaults to `gemini-3.5-flash-lite`)* | Server-only | Primary Gemini extraction model |
| `GEMINI_FALLBACK_MODEL` | Optional *(defaults to `gemini-3.8-flash`)* | Server-only | One-time fallback model exclusively on HTTP `503` |
| `GEMINI_TIMEOUT_MS` | Optional *(defaults to `15000`)* | Server-only | Gemini API timeout in ms |
| `RESEND_API_KEY` | Optional *(required to send lead emails)* | Server-only | Resend API key |
| `RESEND_FROM_EMAIL` | Optional *(required to send lead emails)* | Server-only | Verified sender email/domain in Resend |
| `RESEND_OWNER_EMAIL` | Optional | Server-only | Internal recipient notified when a lead is persisted |
| `RATE_LIMIT_INTAKE_MAX` | Optional *(defaults to `10`)* | Server-only | Max `/api/intake` requests per client window |
| `RATE_LIMIT_INTAKE_WINDOW_SECONDS` | Optional *(defaults to `60`)* | Server-only | Fixed window length in seconds for `/api/intake` |
| `RATE_LIMIT_LEADS_MAX` | Optional *(defaults to `5`)* | Server-only | Max `/api/leads` requests per client window |
| `RATE_LIMIT_LEADS_WINDOW_SECONDS` | Optional *(defaults to `300`)* | Server-only | Fixed window length in seconds for `/api/leads` |
| `RATE_LIMIT_SALT` | Optional | Server-only | Salt for SHA-256 client-key hashing in `api_rate_limits` |
| `AI_DAILY_SPEND_CAP_USD` | Optional *(defaults to `5.00`, clamped `<= 5.00`)* | Server-only | Hard UTC daily Gemini spend cap in USD |
| `AI_DAILY_MAX_REQUESTS` | Optional *(defaults to `1000`)* | Server-only | Hard UTC daily AI request count guard |
| `NEXT_PUBLIC_APP_URL` | Recommended in production | Public | Canonical public origin for SEO metadata, `robots.txt`, and `sitemap.xml` |

---

## Database Initialization

1. Create a free project at [console.neon.tech](https://console.neon.tech/) and copy its **Pooled connection string**.
2. Set `DATABASE_URL` in `.env.local` (or Vercel Environment Variables).
3. Run the idempotent migration runner to apply [001_initial_schema.sql](src/lib/db/migrations/001_initial_schema.sql) and [002_rate_limits_and_ai_usage.sql](src/lib/db/migrations/002_rate_limits_and_ai_usage.sql):

```bash
npm run db:init
```

*(Alternatively, execute both SQL files in order inside the Neon Console SQL Editor.)*

---

## AI Intake & Email Configuration

- **AI Intake (`/api/intake`):** Uses `GEMINI_API_KEY` on the server with `gemini-3.5-flash-lite` (primary) and `gemini-3.8-flash` (one-time `503` fallback), bounded to `4,000` input characters, protected by Neon rate limits and the `$5.00/day` budget reservation cap. When `GEMINI_API_KEY` is omitted, manual workload entry remains 100% functional.
- **Resend Email (`/api/leads`):** Verify a sending domain at [resend.com](https://resend.com/) and configure `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, and optional `RESEND_OWNER_EMAIL`. Lead persistence always runs first; missing credentials or failed deliveries never fail or lose a saved lead.

---

## Deployment & CI/CD

### GitHub Actions CI

[.github/workflows/ci.yml](.github/workflows/ci.yml) runs automatically on pushes and pull requests to `main` using Node.js 22 (`npm ci`, `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build`). Tests mock external Gemini, Resend, and Neon calls so CI requires no paid API credentials.

### Deploying to Vercel

1. Push the repository to GitHub (`main` branch).
2. Import the repository in [vercel.com/new](https://vercel.com/new) (Framework Preset: **Next.js**; [vercel.json](vercel.json) is preconfigured with `npm ci`, `npm run build`, and security/cache headers).
3. Configure Production Environment Variables in **Vercel Project Settings → Environment Variables**:
   - Required: `DATABASE_URL`
   - Recommended: `NEXT_PUBLIC_APP_URL` (`https://<your-vercel-domain>`) and `RATE_LIMIT_SALT` (random 32+ char string)
   - Optional AI Intake: `GEMINI_API_KEY` (and defaults `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`)
   - Optional Email: `RESEND_API_KEY`, verified `RESEND_FROM_EMAIL`, `RESEND_OWNER_EMAIL`
4. Trigger deployment and verify:
   - `GET https://<your-domain>/api/health` returns `status: "ok"` and `services.databaseConfigured: true`.
   - `GET https://<your-domain>/robots.txt`, `/sitemap.xml`, and `/opengraph-image` load cleanly.
   - Saving, loading, and deleting a workload profile persists across browser refreshes.
   - Submitting the lead form saves cleanly without returning PII.

---

## Screenshots

Captured directly from the live production deployment at [https://llm-cost-optimizer-taupe.vercel.app](https://llm-cost-optimizer-taupe.vercel.app):

1. **Dashboard Overview & Plain-English AI Intake**  
   ![Dashboard Overview and AI Intake](docs/screenshots/overview-ai-intake.png)

2. **Live Cost Comparison Charts & Optimization Summary**  
   ![Live Cost Comparison Charts](docs/screenshots/cost-charts-breakdown.png)

3. **Saved Neon Workload Profiles**  
   ![Saved Workload Profiles](docs/screenshots/saved-workload-profiles.png)

4. **Private Lead Capture Review Form**  
   ![Lead Capture Form](docs/screenshots/lead-capture-review.png)

---

## Demo Video

- **Full Walkthrough (~10 min):** [Watch Demo Video on Google Drive](https://drive.google.com/file/d/1r_iXnM_OlmFEbGPA0Yp9B8Ec4_lYTU_G/view?usp=sharing)  
  Direct link: https://drive.google.com/file/d/1r_iXnM_OlmFEbGPA0Yp9B8Ec4_lYTU_G/view?usp=sharing

---

## Assignment Documentation

- [ARCHITECTURE.md](ARCHITECTURE.md) — System architecture, deterministic `BigInt` cost engine, Gemini intake, and Neon security boundaries
- [PRICING_SOURCES.md](PRICING_SOURCES.md) — Official provider rate cards, source URLs, and verification dates
- [MODEL_TIERS.md](MODEL_TIERS.md) — Normalized model tiers (`flagship`, `mid-tier`, `small-efficient`) and lifecycle eligibility
- [PROMPTS.md](PROMPTS.md) — Gemini Developer API prompt contract and extraction schema
- [TESTS.md](TESTS.md) — Automated Vitest suites (10 files, 75 tests), GitHub Actions CI run, and production smoke test results
- [BUILD_LOG.md](BUILD_LOG.md) — Six-day milestone reconstruction and verified Git commit history
- [DEVLOG.md](DEVLOG.md) — Engineering development log, debugging notes, and decisions
- [RETRO.md](RETRO.md) — Engineering retrospective
- [GTM.md](GTM.md) — Go-to-market strategy and validated vs. unvalidated assumptions
- [UNIT_ECONOMICS.md](UNIT_ECONOMICS.md) — Free-tier infrastructure model and enforced `$5/day` AI spend cap
- [METRICS.md](METRICS.md) — North Star metric, supporting input metrics, instrumentation plan, and pivot trigger
- [LANDING_COPY.md](LANDING_COPY.md) — Hero copy, mocked social-proof placeholders, and five product FAQs
- [CUSTOMER_CONVERSATIONS.md](CUSTOMER_CONVERSATIONS.md) — Customer discovery template (pending real-world interviews)

---

## 5 Key Engineering Trade-Offs

1. **`BigInt` Picodollar Arithmetic vs. Floating-Point Math:** Cost calculations in `src/lib/cost-engine/calculator.ts` use `BigInt` scaled picodollar (`1e-12 USD`) integer math to avoid rounding drift across billion-token workloads, trading slightly more verbose scaling code for deterministic precision.
2. **Mutually Exclusive Buckets & Cache-Write Withholding vs. Optimistic Stacking:** Token volumes are partitioned strictly (`cached` → `batch` → `20%` committed real-time spend) and Anthropic cache savings are withheld unless explicit `5m`/`1h` write policies are known, favoring conservative accuracy over inflated headline savings.
3. **Neon PostgreSQL Rate Limits & `$5/day` Budget Caps vs. Managed Redis:** Reusing Neon (`api_rate_limits`, `ai_daily_usage`, `ai_usage_reservations`) avoids paid Redis dependencies and survives serverless restarts, trading slightly higher DB query latency for zero added infrastructure cost and fail-closed budget enforcement.
4. **Stateless PII-Free Share URLs (`?share=1&...`) + `localStorage` Portfolios vs. DB Snapshot Migration:** Shareable links encode only the 9 non-PII `WorkloadInput` parameters (`<= 1,024` chars) with dynamic `/api/og` previews, and multi-line portfolios persist in `localStorage` without altering the existing `workload_profiles` Neon schema—preventing PII leaks and schema churn while keeping shared links single-workload.
5. **Lazy-Loaded Recharts & Deferred Lead Form vs. Synchronous Hydration:** Dynamically importing `CostCharts` (`ssr: false`) with fixed-height skeletons and deferring `LeadCaptureCard` via `IntersectionObserver` lifted Mobile Lighthouse Performance from `72` to `90` (`LCP 1.5s`, `CLS 0`), trading a brief skeleton placeholder for faster mobile interactivity.

---

## Testing & Verification Commands

```bash
npm run lint       # ESLint check
npm run typecheck  # Strict TypeScript check (tsc --noEmit)
npm run test       # Vitest unit & mocked integration suite
npm run build      # Next.js production build
```
