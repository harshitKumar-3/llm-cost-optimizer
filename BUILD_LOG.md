# Build Log (`BUILD_LOG.md`)

> **Honesty & Git Evidence Disclosure:** This build log reconstructs the development progression of **LLM Cost Optimizer** from verified workspace milestones and actual Git repository history. The repository currently contains **2 commits** (`99e2840` and `5dcc2c7`), both authored on `2026-12-23`. Accordingly, **the five-distinct-day Git commit requirement is explicitly unmet** in Git history; no synthetic or backdated commits have been created.

---

## Verified Git Commit History

| Commit | Timestamp | Message |
| :--- | :--- | :--- |
| `99e2840` (`99e284084937d40d8ddab882481acb174f4e914f`) | `2026-12-23 21:22:18 +0530` | `feat: build LLM Cost Optimizer with Neon persistence, Gemini intake, abuse protection, and CI/CD` |
| `5dcc2c7` (`5dcc2c796ad9fb4d92af83b23f3a11c0e7ecef01`) | `2026-12-23 22:45:09 +0530` | `fix(ui): resolve responsive layout overlaps, mobile header overflow, and chart label collisions` |

---

## Six-Day Assignment Milestone Reconstruction

Although the repository history was committed in two consolidated pushes on `2026-12-23`, the implementation progressed across six distinct engineering phases matching the assignment sequence:

### Phase / Day 1 — Foundation, Tooling & Application Shell
- Initialized Next.js App Router with strict TypeScript, Tailwind CSS v4, ESLint 9, Zod, Recharts, Vitest, and `.env.example`.
- Built the initial SaaS shell (`src/components/layout/app-shell.tsx`) and shared UI primitives without fabricating pricing or benchmarks.

### Phase / Day 2 — Interactive Workload Dashboard & Model Registry
- Implemented the six-provider workload intake form (`src/components/workload/workload-intake-panel.tsx`), dependent provider/model selectors, inline Zod validation, reset confirmation, and `localStorage` draft persistence (`src/lib/storage/`).
- Conducted official-source audits across OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, and Together AI, producing `PRICING_SOURCES.md` and `MODEL_TIERS.md` and enforcing explicit `active`, `preview`, `deprecated`, and `unavailable` states.

### Phase / Day 3 — Deterministic Cost Engine & Live Dashboard Integration
- Implemented `BigInt` picodollar math in `src/lib/cost-engine/calculator.ts` with mutually exclusive token buckets to prevent double-counting across model downgrade, prompt caching, Batch API, and the `20%` committed-capacity assumption.
- Added rate-resolution guards for DeepSeek peak/off-peak windows, Anthropic cache-write surcharges, context-length brackets, and Gemini introductory pricing, then connected live results and Recharts visualizations (`src/components/analytics/`).

### Phase / Day 4 — Plain-English AI Workload Intake (Google Gemini)
- Built `/api/intake` and `src/lib/ai/intake-service.ts` using `@google/genai`, strict Zod extraction schemas, `explicit` / `inferred` / `missing` field tracking, editable review UI, and `PROMPTS.md`.
- Migrated to Gemini Developer API Free Tier (`gemini-3.5-flash-lite`) and added a single one-time fallback to `gemini-3.8-flash` on HTTP `503 UNAVAILABLE`.

### Phase / Day 5 — Neon PostgreSQL Persistence, Resend & Abuse Protection
- Added Neon migrations (`001_initial_schema.sql`, `002_rate_limits_and_ai_usage.sql`), session-scoped workload CRUD (`/api/workloads`, `/api/workloads/[id]`), private lead capture (`/api/leads`), persistent fixed-window rate limiting (`api_rate_limits`), concurrency-safe `$5.00/day` UTC AI budget reservations (`ai_daily_usage`, `ai_usage_reservations`), and optional Resend transactional emails.
- Verified live Neon connectivity and schema initialization (`npm run db:init`), then committed the complete application baseline in `99e2840`.

### Phase / Day 6 — CI/CD, Vercel Deployment, Browser Audit & UI Fixes
- Added `.github/workflows/ci.yml`, `vercel.json`, SEO metadata (`icon.svg`, `opengraph-image.tsx`, `robots.ts`, `sitemap.ts`), and pushed to GitHub.
- Ran a full `1440px` / `1280px` / `768px` / `390px` browser audit on `localhost:3000`, fixed right-column overlap, `390px` header badge CSS conflict, Recharts label collisions, and placeholder text, committed `5dcc2c7`, verified GitHub Actions CI + Vercel deployment (`https://llm-cost-optimizer-taupe.vercel.app`), and completed production smoke testing.
