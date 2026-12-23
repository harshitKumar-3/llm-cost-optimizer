# Model Tier Classifications

**Last Updated:** `2026-12-23`

This document defines how **LLM Cost Optimizer** normalizes models across six providers into three comparable tiers (`flagship`, `mid-tier`, and `small-efficient`), separates **provider-defined model tiers** from **our internal classifications**, and enforces lifecycle & pricing verification gating.

---

## 1. Normalized Tier & Lifecycle Policy

| Normalized Tier | Intended Role | Typical Workload Fit |
| :--- | :--- | :--- |
| **`flagship`** | Highest-capability proprietary or large-scale models within a provider's catalog. | Complex multi-step reasoning, long-horizon coding agents, nuanced synthesis, and high-stakes accuracy requirements. |
| **`mid-tier`** | Production workhorse models balancing capability, response latency, and token cost. | General chat assistants, standard code generation, RAG pipelines, and summarization with balanced quality needs. |
| **`small-efficient`** | Compact, low-latency, high-throughput models designed for cost-sensitive scale. | Classification, structured extraction, routing/triage subagents, and high-volume automation. |

**Recommendation Eligibility Policy:**
- Models are clearly separated across four availability states: **`active`**, **`preview`**, **`deprecated`**, and **`unavailable`**.
- Only **`active`** or **`preview`** models that also have **`pricing.status === "verified"`** and **`recommendedForNewWorkloads === true`** (and whose context window can fit the workload's `avgInputTokens` when known) are eligible for optimization recommendations.
- **`deprecated`** models (`gpt-5.4-nano`, `Qwen/Qwen3.5-397B-A17B`) and **`unavailable`** models (`meta-llama/Llama-4-Maverick-17B-128E-Instruct`, `meta-llama/Llama-4-Scout-17B-16E-Instruct`) are strictly excluded from recommendations.
- Older and newer model checkpoints with distinct pricing (e.g., `deepseek-ai/DeepSeek-V4.1-Flash` FP8 vs. `deepseek-ai/DeepSeek-V4.1-Flash-1214` FP4, and Anthropic `5.5` vs. `5.6` releases) are registered as separate entries and never silently aliased.

---

## 2. Provider-Defined Tiers vs. Internal Normalization

| Provider | Model ID | Availability | Recommended | Provider-Defined Tier / Positioning | Official Documentation / Benchmark Basis | Normalized Tier (Ours) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **OpenAI** | `gpt-5.4` | `active` | Yes | Flagship (`GPT-5.4`) | Official docs position GPT-5.4 for heavy reasoning, complex coding, and agentic workflows; `<=272K` std / `1.05M` opt-in (`platform.openai.com/docs/models`). | `flagship` |
| **OpenAI** | `gpt-5.4-mini` | `active` | Yes | Mini (`GPT-5.4 mini`) | Official OpenAI announcement cites >2x speed vs GPT-5 mini and coding/computer-use scores on **SWE-Bench Pro** and **OSWorld-Verified**; `400K` context (`openai.com`). | `mid-tier` |
| **OpenAI** | `gpt-6-luna` | `active` | Yes | Luna (`GPT-6 Luna`) | Official OpenAI docs designate Luna (`1.05M` context, `<=272K` / `>272K` brackets) as the active cost-sensitive tier and migration target for `gpt-5.4-nano` (`openai.com`). | `small-efficient` |
| **OpenAI** | `gpt-5.4-nano` | `deprecated` | **No** | Nano (`Deprecated 2026-10-01`) | Officially deprecated Oct 1, 2026 (shutdown Apr 1, 2027); retained for baseline migration reference only (`platform.openai.com/docs/deprecations`). | `small-efficient` |
| **Anthropic** | `claude-fable-5-2` | `active` | Yes | Fable | Official docs position Fable as top-tier reasoning & long-horizon agentic work (`docs.anthropic.com`). | `flagship` |
| **Anthropic** | `claude-opus-5-6` | `active` | Yes | Opus (5.6) | Introduced Dec 21, 2026; flagship Opus release for long-running agentic coding (`docs.anthropic.com`). | `flagship` |
| **Anthropic** | `claude-sonnet-5-6` | `active` | Yes | Sonnet (5.6) | Introduced Dec 21, 2026; balanced Sonnet release (`docs.anthropic.com`). | `mid-tier` |
| **Anthropic** | `claude-haiku-5-5` | `active` | Yes | Haiku | Official docs position Haiku as the fastest tier for high-volume tasks, with `<=100K` and `>100K` pricing brackets (`docs.anthropic.com`). | `small-efficient` |
| **Anthropic** | `claude-opus-5-5` | `active` | Yes | Opus (5.5) | Released Sept 22, 2026; listed as active on Anthropic's official model deprecations page (`platform.claude.com/docs/en/about-claude/model-deprecations`). | `flagship` |
| **Anthropic** | `claude-sonnet-5-5` | `active` | Yes | Sonnet (5.5) | Listed as active across the Claude API and cloud partners (`platform.claude.com/docs/en/about-claude/model-deprecations`). | `mid-tier` |
| **Google Gemini** | `gemini-3.1-pro-preview` | `preview` | Yes | Pro (Preview) | Official Gemini docs position 3.1 Pro for advanced reasoning & engineering (`<=200K` / `>200K` tiers, `ai.google.dev`). | `flagship` |
| **Google Gemini** | `gemini-3.8-flash` | `active` | Yes | Flash | Official Gemini docs position Flash as the high-throughput production workhorse; intro pricing expires `2026-12-31` (`ai.google.dev`). | `mid-tier` |
| **Google Gemini** | `gemini-3.5-flash-lite` | `active` | Yes | Flash-Lite | Official Gemini docs position Flash-Lite as the fast, low-cost tier for high-frequency execution (`ai.google.dev`). | `small-efficient` |
| **Mistral** | `mistral-large-latest` | `active` | Yes | Large (`Mistral Large 4`) | Official Mistral docs designate Large as the premier/flagship tier (`docs.mistral.ai`). | `flagship` |
| **Mistral** | `mistral-small-latest` | `active` | Yes | Small (`Mistral Small 4`) | **Internal normalization:** Mistral deprecated `mistral-medium-latest` (retiring Apr 30, 2027) and recommends transitioning to `mistral-small-latest` or `mistral-large-latest`. Classified as `mid-tier` relative to Large 4 and Ministral 8B. | `mid-tier` |
| **Mistral** | `ministral-8b-latest` | `active` | Yes | Ministral Edge (`8B`) | Official Mistral docs categorize Ministral as the compact edge-model family (`docs.mistral.ai`). | `small-efficient` |
| **DeepSeek** | `deepseek-v4-pro` | `active` | Yes | V4 Pro (`DeepSeek-V4-Pro-0813`) | Supported model on DeepSeek's official pricing page with peak/off-peak & cache-hit/miss rates (`api-docs.deepseek.com/quick_start/pricing`). | `flagship` |
| **DeepSeek** | `deepseek-flash` | `active` | Yes | Flash (`DeepSeek-V4.1-Flash-1214`) | **Internal normalization:** Mapped to `small-efficient` based on Flash positioning and `$0.30/$1.20` peak rates (`api-docs.deepseek.com/quick_start/pricing`). | `small-efficient` |
| **Together AI** | `deepseek-ai/DeepSeek-V4.1-Flash` | `active` | Yes | Base / `1017` FP8 Serverless | **Internal normalization:** Base/1017 FP8 serverless checkpoint (`$0.30/$1.20`) mapped to `mid-tier` (`docs.together.ai`). | `mid-tier` |
| **Together AI** | `deepseek-ai/DeepSeek-V4.1-Flash-1214` | `active` | Yes | `1214` FP4 Serverless | **Internal normalization:** Dec 14 FP4 checkpoint (`$0.24/$0.96`, enhanced parallel tool calls) tracked separately from `1017` FP8 (`docs.together.ai`). | `mid-tier` |
| **Together AI** | `Qwen/Qwen3.5-9B` | `active` | Yes | Compact 9B Serverless | **Internal normalization:** Mapped to `small-efficient` due to compact 9B parameter size (`$0.17/$0.25`, `262K` context, `together.ai`). | `small-efficient` |
| **Together AI** | `Qwen/Qwen3.5-397B-A17B` | `deprecated` | **No** | Open-weight 397B MoE | Removed from active instant serverless inference on Together AI (`docs.together.ai`). | `flagship` |
| **Together AI** | `meta-llama/Llama-4-Maverick-17B-128E-Instruct` | `unavailable` | **No** | Dedicated / MoE (128E) | Public serverless per-1M-token rate card unavailable on `together.ai`; excluded from recommendations. | `mid-tier` |
| **Together AI** | `meta-llama/Llama-4-Scout-17B-16E-Instruct` | `unavailable` | **No** | Dedicated / MoE (16E) | Public serverless per-1M-token rate card unavailable on `together.ai`; excluded from recommendations. | `small-efficient` |

---

## 3. Official Reference Sources

- **OpenAI:** https://platform.openai.com/docs/models, https://platform.openai.com/docs/deprecations, and https://openai.com/api/pricing/
- **Anthropic:** https://docs.anthropic.com/en/docs/about-claude/models, https://platform.claude.com/docs/en/about-claude/model-deprecations, and https://platform.claude.com/docs/en/about-claude/pricing
- **Google Gemini:** https://ai.google.dev/gemini-api/docs/models and https://ai.google.dev/gemini-api/docs/pricing
- **Mistral:** https://docs.mistral.ai/getting-started/models/models_overview/ and https://mistral.ai/pricing
- **DeepSeek:** https://api-docs.deepseek.com/ and https://api-docs.deepseek.com/quick_start/pricing
- **Together AI:** https://docs.together.ai/docs/serverless-models and https://www.together.ai/pricing
