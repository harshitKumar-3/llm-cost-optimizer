# Pricing Sources & Model Registry Audit

**Audit Date:** `2026-12-23`  
**Currency:** `USD` (per 1,000,000 tokens unless otherwise noted)  
**Source Policy:** Official provider documentation and official provider pricing/deprecation pages only. Models are marked `deprecated` only when official provider documentation explicitly announces deprecation; models or specific pricing dimensions lacking verified public per-1M-token rates are marked `unavailable` / `null` (never `0` or estimated) and excluded from cost comparisons and savings claims.

---

## Key Pricing Audit Findings & Modeling Safeguards (`2026-12-23`)

1. **DeepSeek (`deepseek`) — Peak-Rate Estimation & Cache-Hit vs. Cache-Miss Separation:**
   - Both `deepseek-flash` (`DeepSeek-V4.1-Flash-1214`) and `deepseek-v4-pro` (`DeepSeek-V4-Pro-0813`) charge separate rates for **cache-hit input**, **cache-miss input**, and **output**, AND offer a **50% off-peak discount** outside UTC peak windows (`01:00–04:00 UTC` and `06:00–10:00 UTC`, Mon–Fri excluding Chinese public holidays).
   - Because standard workload forms do not capture UTC scheduling, the optimizer labels all default DeepSeek runs as **Peak-rate estimation** (while supporting explicit `"off_peak"` calculation options) and shows exact off-peak assumptions in the results UI.

2. **Together AI (`together_ai`) — Distinct Model Checkpoints (`1017` FP8 vs. `1214` FP4):**
   - `deepseek-ai/DeepSeek-V4.1-Flash` (base / `1017` FP8, `$0.30` in / `$1.20` out / `$0.006` cached) and **`deepseek-ai/DeepSeek-V4.1-Flash-1214`** (newer Dec 14 FP4 checkpoint, **`$0.24` in / `$0.96` out / `$0.0048` cached**) are cataloged separately rather than conflated. Fast/Spot variants (`-1017-fast`, `-1017-spot`, `-1214-fast`) and `+25%` US geo endpoint rates are documented as unmodeled variants.
   - `Qwen/Qwen3.5-9B` is verified active on Together AI serverless (`$0.17` in / `$0.25` out, `262,144` context); cached input and model-specific Batch API eligibility are unverified (`Unavailable`).
   - `Qwen/Qwen3.5-397B-A17B` (`deprecated`) and `meta-llama/Llama-4-Maverick-17B-128E-Instruct` / `meta-llama/Llama-4-Scout-17B-16E-Instruct` (`unavailable`) remain strictly excluded from recommendations.

3. **Anthropic (`anthropic`) — Separate Cache-Read, Cache-Write (`5m`/`1h`), Batch & Long-Context Accounting:**
   - Every Anthropic Claude model specifies **5-minute (`1.25×` base input)** and **1-hour (`2.00×` base input)** cache-write rates alongside cache-read rates (`$0.20` Fable/Opus, `$0.10` Sonnet, `$0.01` Haiku `<=100K`).
   - **Rule enforced in engine:** Because standard workload inputs specify only repeated-prefix percentage—not cache TTL or cache creation frequency—the calculator **withholds optimistic read-only caching savings** by default when cache-write surcharges apply, unless explicit `cacheWritePolicy` parameters (`ttl`, `writeShareOfRepeatedPrefixPercent`) are supplied so write costs are explicitly deducted.
   - `claude-haiku-5-5` applies a separate **5× tier** for prompts `>100K` tokens (`$0.50` in / `$2.50` out / `$0.05` read / `$0.625` 5m write / `$1.00` 1h write), which the engine selects automatically when `avgInputTokens > 100,000`.

4. **Google Gemini (`google_gemini`) — Today's Active Introductory Price vs. Future `2027-01-01` Rate:**
   - On `2026-12-23`, `gemini-3.8-flash` uses its **active introductory pricing** (`$0.75` input / `$3.75` output / `$0.075` cached, Batch `50%` off, cache storage `$0.50/1M/hr`), valid through **`2026-12-31`**.
   - Scheduled standard pricing (**`$1.50` input / `$7.50` output / `$0.15` cached / `$1.00/1M/hr` storage** starting **`2027-01-01`**) is stored as future-dated schedule metadata and surfaced as a warning—never displayed as today's active price.
   - `gemini-3.1-pro-preview` automatically steps up at `>200K` input tokens (`$4.00` in / `$18.00` out / `$0.40` cached). Context cache hourly storage fees (`$0.50–$4.50/1M/hr`) are explicitly noted as excluded from token-only estimates.

5. **OpenAI (`openai`) — Verified `<=272K` vs. `>272K` Context Brackets:**
   - `gpt-5.4` (`1,050,000` opt-in context): `<=272K` (`$2.50/$15.00/$0.25`, Batch `50%`), `>272K` (`$5.00/$30.00/$0.50`, Batch `50%`).
   - `gpt-5.4-mini` (`400,000` context): flat `$0.75/$4.50/$0.075` across full context window, Batch `50%` (`$0.375/$2.25`).
   - `gpt-6-luna` (`1,050,000` context): `<=272K` (`$0.10/$0.50/$0.01`, Batch `50%`), `>272K` (`$0.20/$0.75/$0.02`; long-context batch rate not separately verified → Batch withheld above `272K`).
   - `gpt-5.4-nano`: verified **`deprecated`** (notice `2026-10-01`, shutdown `2027-04-01`, migrate to `gpt-6-luna`); excluded from active recommendations.

---

## Full Model Pricing & Lifecycle Table (`2026-12-23`)

| Provider | Model ID | Status | Rec. | Context Window | Standard / Peak Input (1M) | Output (1M) | Cache Read / Hit (1M) | Cache Write (5m / 1h per 1M) | Batch API | Brackets / Time / Future Schedules | Official Source URL | Verified Date |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| OpenAI | `gpt-5.4` | Active | Yes | 1,050,000 | $2.50 *(<=272K)* | $15.00 *(<=272K)* | $0.25 | Standard (1×) | 50% off ($1.25 / $7.50) | `>272K`: $5.00 in / $30.00 out / $0.50 cache; regional +10% | https://openai.com/api/pricing/ | 2026-12-23 |
| OpenAI | `gpt-5.4-mini` | Active | Yes | 400,000 | $0.75 | $4.50 | $0.075 | Standard (1×) | 50% off ($0.375 / $2.25) | Flat rate across 400K window; regional +10% | https://openai.com/api/pricing/ | 2026-12-23 |
| OpenAI | `gpt-6-luna` | Active | Yes | 1,050,000 | $0.10 *(<=272K)* | $0.50 *(<=272K)* | $0.01 | Standard (1×) | 50% off *(<=272K: $0.05 / $0.25)* | `>272K`: $0.20 in / $0.75 out / $0.02 cache (batch unverified >272K) | https://openai.com/api/pricing/ | 2026-12-23 |
| OpenAI | `gpt-5.4-nano` | **Deprecated** | **No** | 400,000 | $0.20 *(depr.)* | $1.25 *(depr.)* | $0.02 *(depr.)* | Standard (1×) | 50% off *(depr.)* | Notice `2026-10-01`; shutdown `2027-04-01`; migrate to `gpt-6-luna` | https://platform.openai.com/docs/deprecations | 2026-12-23 |
| Anthropic | `claude-fable-5-2` | Active | Yes | 1,000,000 | $8.00 | $40.00 | $0.20 | **$10.00 / $16.00** | 50% off ($4.00 / $20.00) | Uniform up to 1M context; Fast mode 2×; US geo 1.1× | https://platform.claude.com/docs/en/about-claude/pricing | 2026-12-23 |
| Anthropic | `claude-opus-5-6` | Active | Yes | 1,000,000 | $4.00 | $20.00 | $0.20 | **$5.00 / $8.00** | 50% off ($2.00 / $10.00) | Introduced `2026-12-21`; uniform up to 1M; US geo 1.1× | https://platform.claude.com/docs/en/about-claude/pricing | 2026-12-23 |
| Anthropic | `claude-sonnet-5-6` | Active | Yes | 1,000,000 | $2.00 | $10.00 | $0.10 | **$2.50 / $4.00** | 50% off ($1.00 / $5.00) | Introduced `2026-12-21`; uniform up to 1M; US geo 1.1× | https://platform.claude.com/docs/en/about-claude/pricing | 2026-12-23 |
| Anthropic | `claude-haiku-5-5` | Active | Yes | 1,000,000 | $0.10 *(<=100K)* | $0.50 *(<=100K)* | $0.01 *(<=100K)* | **$0.125 / $0.20** | 50% off ($0.05 / $0.25) | `>100K`: $0.50 in / $2.50 out / $0.05 read / $0.625-$1.00 write; batch 50% | https://platform.claude.com/docs/en/about-claude/pricing | 2026-12-23 |
| Anthropic | `claude-opus-5-5` | Active | Yes | 1,000,000 | $4.00 | $20.00 | $0.20 | **$5.00 / $8.00** | 50% off ($2.00 / $10.00) | Released `2026-09-22`; listed active on official deprecations page | https://platform.claude.com/docs/en/about-claude/model-deprecations | 2026-12-23 |
| Anthropic | `claude-sonnet-5-5` | Active | Yes | 1,000,000 | $2.00 | $10.00 | $0.10 | **$2.50 / $4.00** | 50% off ($1.00 / $5.00) | Listed active alongside 5.6; uniform up to 1M; US geo 1.1× | https://platform.claude.com/docs/en/about-claude/model-deprecations | 2026-12-23 |
| Google Gemini | `gemini-3.1-pro-preview` | Preview | Yes | 1,048,576 | $2.00 *(<=200K)* | $12.00 *(<=200K)* | $0.20 *(<=200K)* | Storage $4.50/1M/hr | 50% off ($1.00 / $6.00) | `>200K`: $4.00 in / $18.00 out / $0.40 cached (Batch $2.00 / $9.00) | https://ai.google.dev/gemini-api/docs/pricing | 2026-12-23 |
| Google Gemini | `gemini-3.8-flash` | Active | Yes | 1,048,576 | **$0.75** *(intro)* | **$3.75** *(intro)* | **$0.075** *(intro)* | Storage $0.50/1M/hr | 50% off ($0.375 / $1.875) | Intro active through `2026-12-31`; **`2027-01-01`: $1.50 / $7.50 / $0.15** | https://ai.google.dev/gemini-api/docs/pricing | 2026-12-23 |
| Google Gemini | `gemini-3.5-flash-lite` | Active | Yes | 1,048,576 | $0.30 | $2.50 | $0.03 | Storage $1.00/1M/hr | 50% off ($0.15 / $1.25) | Permanent standard rate; cache storage excluded from token math | https://ai.google.dev/gemini-api/docs/pricing | 2026-12-23 |
| Mistral | `mistral-large-latest` | Active | Yes | Unavailable | $0.70 | $2.10 | $0.07 | Standard / N/A | 50% off ($0.35 / $1.05) | Regional EU/US endpoints +10%; exact `-latest` max context unverified | https://mistral.ai/pricing | 2026-12-23 |
| Mistral | `mistral-small-latest` | Active | Yes | 262,144 | $0.15 | $0.60 | Unavailable | N/A | 50% off ($0.075 / $0.30) | Cached input not listed on Mistral table; regional +10% | https://mistral.ai/pricing | 2026-12-23 |
| Mistral | `ministral-8b-latest` | Active | Yes | 262,144 | $0.15 | $0.15 | Unavailable | N/A | 50% off ($0.075 / $0.075) | Cached input not listed on Mistral table; regional +10% | https://mistral.ai/pricing | 2026-12-23 |
| DeepSeek | `deepseek-v4-pro` | Active | Yes | 1,000,000 | **$1.32** *(peak miss)* | **$3.96** *(peak)* | **$0.044** *(peak hit)* | Standard (no write fee) | Unavailable (Not offered) | Off-peak (50% off): **$0.66 miss / $0.022 hit / $1.98 out** | https://api-docs.deepseek.com/quick_start/pricing | 2026-12-23 |
| DeepSeek | `deepseek-flash` | Active | Yes | 1,000,000 | **$0.30** *(peak miss)* | **$1.20** *(peak)* | **$0.006** *(peak hit)* | Standard (no write fee) | Unavailable (Not offered) | Off-peak (50% off): **$0.15 miss / $0.003 hit / $0.60 out** | https://api-docs.deepseek.com/quick_start/pricing | 2026-12-23 |
| Together AI | `deepseek-ai/DeepSeek-V4.1-Flash` | Active | Yes | 1,000,000 | $0.30 *(base/1017 FP8)* | $1.20 | $0.006 | N/A / Unverified | Unavailable | Distinct from `-1214` FP4; US endpoints +25%; `-fast`/`-spot` vary | https://www.together.ai/pricing | 2026-12-23 |
| Together AI | `deepseek-ai/DeepSeek-V4.1-Flash-1214` | Active | Yes | 1,000,000 | **$0.24** *(1214 FP4)* | **$0.96** | **$0.0048** | N/A / Unverified | Unavailable | `-1214-fast` NVFP4 is $0.48/$1.92/$0.0096; US endpoints +25% | https://www.together.ai/pricing | 2026-12-23 |
| Together AI | `Qwen/Qwen3.5-9B` | Active | Yes | 262,144 | $0.17 | $0.25 | Unavailable | N/A / Unverified | Unavailable | Active serverless; cached & model-specific Batch rates unverified | https://www.together.ai/pricing | 2026-12-23 |
| Together AI | `Qwen/Qwen3.5-397B-A17B` | **Deprecated** | **No** | Unavailable | Unavailable | Unavailable | Unavailable | Unavailable | Unavailable | Removed from active instant serverless inference | https://www.together.ai/pricing | 2026-12-23 |
| Together AI | `meta-llama/Llama-4-Maverick-17B-128E-Instruct` | **Unavailable** | **No** | Unavailable | Unavailable | Unavailable | Unavailable | Unavailable | Unavailable | Dedicated GPU billing; no public serverless per-1M rate card | https://www.together.ai/pricing | 2026-12-23 |
| Together AI | `meta-llama/Llama-4-Scout-17B-16E-Instruct` | **Unavailable** | **No** | Unavailable | Unavailable | Unavailable | Unavailable | Unavailable | Unavailable | Public serverless per-1M rate unavailable on `together.ai` | https://www.together.ai/pricing | 2026-12-23 |
