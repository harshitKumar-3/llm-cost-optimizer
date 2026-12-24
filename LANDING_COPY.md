# Landing Page Copy (`LANDING_COPY.md`)

## Hero Headline *(8 words — max 10)*
**Understand and optimize your monthly LLM token spend.**

## Subheadline *(22 words — max 25)*
Model workloads across six providers using audited official pricing, deterministic optimization math, and plain-English AI intake—with zero fabricated savings.

## Primary CTA
**Analyze Workload Profile** *(secondary: **Describe Your Workload with AI**)*

---

## Social Proof *(Mocked / Placeholder — Not Real Customer Quotes)*

> **Disclaimer:** The testimonials below are **mocked layout placeholders** created solely for landing-page structure. No real customer quotes or endorsements are claimed.

- *"Mocked Placeholder: Comparing prompt caching and batch discounts side-by-side helped our team spot a 40% over-estimation in our spreadsheet."* — **Mocked Persona, Engineering Lead**
- *"Mocked Placeholder: Having official source links and explicit unavailable states made it easy to share cost estimates with finance."* — **Mocked Persona, Technical Founder**

---

## Five Product FAQs

### 1. Where do the model prices come from, and are any prices estimated?
Every price is sourced from official provider pricing and deprecation documentation across OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, and Together AI (recorded in `PRICING_SOURCES.md`). Models or features without verified public rates (such as Together AI dedicated Llama-4 endpoints or DeepSeek Batch API) are marked **Unavailable** and excluded from savings—never treated as `$0`.

### 2. How does the calculator prevent double-counting discounts?
The deterministic `BigInt` cost engine partitions monthly input and output tokens into mutually exclusive buckets: repeated-prefix tokens go to Prompt Caching first, remaining uncached tokens go to Batch Processing, and the `20%` committed-capacity assumption applies only to leftover real-time standard-rate spend.

### 3. Does the AI workload parser calculate prices or recommend models?
No. Google Gemini (`/api/intake`) is used strictly to extract structured workload parameters from plain-English descriptions and tag each field as `explicit`, `inferred`, or `missing`. All cost math, model filtering, and savings projections run 100% deterministically in TypeScript.

### 4. What data is stored, and how is my privacy protected?
Saved workload profiles are scoped to an anonymous `HttpOnly` browser session cookie (`llm_optimizer_session`) in Neon PostgreSQL (with automatic `localStorage` fallback). Shareable result links encode only non-PII workload parameters in URL query strings. Lead-capture inquiries are stored privately in `captured_leads` with no public read endpoints.

### 5. What happens if Gemini AI intake is unavailable or hits a rate limit?
You can always configure, calculate, save, and share workloads manually without any AI call. The intake API enforces server-side rate limits, a hard `$5.00/day` UTC budget cap, bounded retries, and automatic model fallback—and preserves manual entry on any failure.
