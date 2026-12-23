# Go-To-Market Strategy (`GTM.md`)

> **Evidence Note:** This document separates **Validated Implementation Facts** (features built and verified in production) from **Unvalidated GTM Assumptions** (target customer behavior, pricing, and conversion hypotheses not yet tested with real buyers).

---

## 1. Positioning & Value Proposition

**LLM Cost Optimizer** helps engineering teams model monthly LLM token spend across six providers (OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, and Together AI) using audited official rate cards and deterministic, non-double-counting optimization math. Unlike generic spreadsheets or opaque AI calculators, it separates model-tier downgrades, prompt caching (with cache-write accounting), Batch API discounts, and committed-capacity assumptions (`20%` non-official assumption), and pairs them with a plain-English Gemini intake parser.

---

## 2. Target Customers & Ideal Customer Profile (ICP)

- **Primary ICP (Assumption):** Seed-to-Series B SaaS engineering leads, AI product engineers, and technical founders running `100K–50M+` monthly LLM requests who need fast, defensible cost projections before refactoring prompts or migrating models.
- **Secondary ICP (Assumption):** Technical consultants, FinOps analysts, and agency teams preparing client architecture proposals across multiple model providers.
- **Anti-ICP:** Hobbyists making negligible API calls or large enterprises already locked into custom unpublished enterprise agreements (since the tool relies on public list pricing).

---

## 3. Competitors & Alternatives

| Alternative | Strengths | Limitations Addressed by LLM Cost Optimizer |
| :--- | :--- | :--- |
| **Manual Spreadsheets** | Flexible, familiar | Error-prone on context brackets, cache-write surcharges, and double-counting caching + batch discounts. |
| **Provider Pricing Pages** | Authoritative source | Difficult to compare 6 providers side-by-side or model mixed repeated-prefix and batch workloads. |
| **Observability Platforms** *(e.g., Helicone, Langfuse)* | Real-time production telemetry | Require SDK instrumentation before showing estimates; this tool models spend pre-integration from a plain-English description. |

---

## 4. Acquisition Channels & Launch Strategy

- **Developer Communities (Assumption):** Publish technical breakdowns of real token-math pitfalls (e.g., Anthropic cache-write breakeven, DeepSeek peak vs. off-peak UTC windows, Gemini introductory pricing expiration) on Hacker News, Reddit (`r/LocalLLaMA`, `r/MachineLearning`), X/Twitter, and LinkedIn, linking to the live tool at `https://llm-cost-optimizer-taupe.vercel.app`.
- **Open-Source Credibility (Validated Asset):** Repository (`https://github.com/harshitKumar-3/llm-cost-optimizer`) includes transparent `PRICING_SOURCES.md`, `MODEL_TIERS.md`, and deterministic `BigInt` math so engineers can inspect every formula.
- **Product-Led Funnel (Validated Feature, Unvalidated Conversion):** Users run an instant analysis without sign-up, save profiles to their browser session in Neon PostgreSQL, and can optionally submit a private review request via the Lead Capture form.

---

## 5. Monetization Hypothesis (Unvalidated)

- **Phase 1 — Free Self-Serve Tool (Current):** Zero-friction calculator + session-saved workloads funded within free-tier infrastructure limits and a `$5/day` AI cap.
- **Phase 2 — Advisory / Team Tier (Assumption):** Offer paid architecture reviews, saved multi-workspace team accounts, or exported CFO-ready reports (`$29–$99/mo` SaaS or fixed-fee audit) **only after** validating demand through real customer conversations and lead-form inquiries.

---

## 6. Validated Findings vs. Open Assumptions

- **Validated:** The deployed application calculates deterministic spend across 24 cataloged models (21 verified prices), persists profiles in Neon PostgreSQL, validates inputs cleanly on desktop and mobile, and enforces rate limits and a `$5/day` AI cap.
- **Needs Validation:** Actual user acquisition cost, lead-to-call conversion rate, willingness to pay for team features, and whether users prefer plain-English AI intake over manual sliders.
