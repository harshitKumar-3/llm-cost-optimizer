# Unit Economics & Infrastructure Cost Model (`UNIT_ECONOMICS.md`)

> **Important:** No customer revenue, paid subscriptions, or conversion rates are assumed or fabricated in this document. All figures reflect the **verified free-tier infrastructure configuration** and **enforced hard spend caps** in the deployed codebase.

---

## 1. Current Infrastructure & Third-Party Service Assumptions

The production application (`https://llm-cost-optimizer-taupe.vercel.app`) is engineered to operate on free developer tiers with strict server-side abuse protections:

| Service | Tier / Configuration | Role in Application | Cost Behavior & Limits |
| :--- | :--- | :--- | :--- |
| **Vercel** | Hobby Tier *(Free)* | Hosts Next.js 16 App Router frontend, `/api/health`, `/api/intake`, `/api/leads`, `/api/workloads`. | `$0/mo` within Hobby bandwidth and serverless execution quotas; subject to non-commercial / fair-use Hobby limits. |
| **Neon PostgreSQL** | Free Tier *(Serverless Postgres)* | Persists `workload_profiles`, `captured_leads`, `api_rate_limits`, `ai_daily_usage`, and `ai_usage_reservations`. | `$0/mo` within Neon Free Tier compute/storage limits (`databaseConfigured: true` verified on `/api/health`). |
| **Google Gemini Developer API** | Free Tier (`gemini-3.5-flash-lite` primary, `gemini-3.8-flash` `503` fallback) | Powers optional plain-English extraction in `/api/intake`. | `$0` on Free Tier within Google's RPM/TPM/RPD quotas; **not required** for core deterministic cost calculations. |
| **Resend** | Free Tier *(Optional, currently unconfigured in prod)* | Sends optional lead confirmations and owner notifications (`resendConfigured: false` on `/api/health`). | `$0/mo` within free daily/monthly email limits once a verified sender domain (`RESEND_FROM_EMAIL`) is added. |

---

## 2. Enforced AI Spend Cap & Abuse Protection

Even if an environment were later attached to a pay-as-you-go Gemini key, the backend enforces hard cost ceilings in `src/lib/db/ai-usage.ts` and `src/lib/db/rate-limit.ts`:

- **Hard Daily AI Spend Cap (`AI_DAILY_SPEND_CAP_USD`):** Default and hard-clamped maximum of **`$5.00 USD/day`** (`5,000,000` micro-USD per UTC date in `ai_daily_usage`), yielding a worst-case monthly ceiling of **`~$155/month`** (`31 × $5.00`) if saturated every day on paid billing, and **`$0/month`** while operating on the Gemini Free Tier.
- **Daily Request Guard (`AI_DAILY_MAX_REQUESTS`):** Defaults to `1,000` AI requests per UTC day.
- **Atomic Reservation & Release:** Every `/api/intake` request reserves estimated micro-USD before calling Gemini and settles actual token cost or releases the reservation on failure, preventing concurrent bursts from bypassing the daily cap. If Neon tracking is unavailable, `/api/intake` rejects requests safely rather than allowing unbounded AI spend.
- **Persistent Route Rate Limits:**
  - `/api/intake`: `10` requests per `60` seconds per hashed client key (`RATE_LIMIT_INTAKE_MAX` / `RATE_LIMIT_INTAKE_WINDOW_SECONDS`).
  - `/api/leads`: `5` requests per `300` seconds per hashed client key (`RATE_LIMIT_LEADS_MAX` / `RATE_LIMIT_LEADS_WINDOW_SECONDS`).

---

## 3. Core Cost-to-Serve Advantage

Because **100% of cost calculations, chart rendering, and model comparisons run deterministically** in TypeScript (`src/lib/cost-engine/calculator.ts`) without LLM calls, the marginal compute and API cost of a manual workload analysis is effectively **$0**. Only optional AI intake and database persistence consume external quotas.

---

## 4. What Is Free-Tier Dependent vs. Needs Future Validation

- **Free-Tier Dependent:** Zero-cost hosting, Postgres persistence, and AI parsing rely on staying within Vercel Hobby, Neon Free, and Gemini Free Tier limits.
- **Needs Future Validation:** Real monthly active users, percentage of users who trigger `/api/intake` vs. manual sliders, database row growth in `api_rate_limits` / `workload_profiles`, commercial hosting upgrade triggers (Vercel Pro / Neon Launch), and whether future revenue can cover paid infrastructure tiers.
