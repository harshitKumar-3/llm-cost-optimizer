# AI Workload Intake Prompts & Gemini Extraction Contract

> **Important:** AI is used **only** to extract structured workload parameters from plain-English descriptions via Google's **Gemini Developer API** (`@google/genai` SDK). All cost calculations, token-partitioning math, and optimization comparisons remain 100% deterministic in [`src/lib/cost-engine/calculator.ts`](src/lib/cost-engine/calculator.ts). Gemini never computes prices or makes unsupported pricing claims.

---

## 1. Environment Configuration & Free-Tier Model

- `GEMINI_API_KEY`: Server-only Gemini Developer API key (never exposed to browser code).
- `GEMINI_MODEL`: Primary Gemini model identifier (default: `gemini-3.5-flash-lite`).
- `GEMINI_FALLBACK_MODEL`: Primary fallback Gemini model used on transient `503`/`500`/`502`/`504`, short `429`, or `404` model errors (default: `gemini-3.1-flash-lite`, with `gemini-3.8-flash` as secondary backup when time remains within `GEMINI_TIMEOUT_MS`).
- `GEMINI_TIMEOUT_MS`: Overall server request timeout in milliseconds across retries and fallbacks (default: `15000`, clamped `1000..60000`).

**Free-Tier Model Selection:**
- **`gemini-3.5-flash-lite`** (primary), **`gemini-3.1-flash-lite`** (first fallback), and **`gemini-3.8-flash`** (secondary fallback) are verified active in Google's Gemini Developer API `v1beta/models` catalog:
  - https://ai.google.dev/gemini-api/docs/models
  - https://ai.google.dev/gemini-api/docs/pricing
  - https://ai.google.dev/gemini-api/docs/rate-limits
- No paid billing configuration is required; if free-tier quotas or keys are unavailable, the manual workload entry form remains completely functional.

---

## 2. System Prompt

Passed via `config.systemInstruction` in `@google/genai` (`ai.models.generateContent`) and generated dynamically by `buildIntakeSystemPrompt()` in [`src/lib/ai/intake-prompts.ts`](src/lib/ai/intake-prompts.ts) from [`src/lib/models/pricing-registry.ts`](src/lib/models/pricing-registry.ts):

```text
You are a structured workload intake parser for an LLM Cost Optimizer.
Your ONLY job is to extract workload parameters from the user's plain-English description into strict JSON.
Do NOT calculate costs, estimate token prices, invent numbers, or recommend models.

Supported providers (use exact provider ID):
- openai (OpenAI)
- anthropic (Anthropic)
- google_gemini (Google Gemini)
- mistral (Mistral)
- deepseek (DeepSeek)
- together_ai (Together AI)

Supported models in catalog (use exact model ID when matched):
<dynamically injected list of verified catalog model IDs, providers, display names, and lifecycle statuses>
```

---

## 3. User Prompt Template

Passed as `contents` to `ai.models.generateContent`:

```text
Extract the LLM workload configuration from this description:

"""
<trimmed user description (10..4000 characters)>
"""
```

---

## 4. Structured JSON Configuration (`@google/genai`)

The server calls `ai.models.generateContent` with:
- `temperature: 0`
- `responseMimeType: "application/json"`
- `abortSignal: controller.signal` (enforcing `GEMINI_TIMEOUT_MS`)

Responses are validated against `rawLlmExtractionResponseSchema` in [`src/lib/ai/intake-schema.ts`](src/lib/ai/intake-schema.ts):

```json
{
  "fields": {
    "currentProvider": { "value": "openai", "source": "inferred", "note": "Inferred from GPT-5.4" },
    "currentModelId": { "value": "gpt-5.4", "source": "explicit" },
    "monthlyRequests": { "value": 200000, "source": "explicit" },
    "avgInputTokens": { "value": 1500, "source": "explicit" },
    "avgOutputTokens": { "value": 300, "source": "explicit" },
    "taskType": { "value": "chat", "source": "inferred", "note": "Inferred from customer-support requests" },
    "qualityRequirement": { "value": "balanced", "source": "explicit" },
    "repeatedPrefixSharePercent": { "value": 40, "source": "explicit" },
    "batchEligibleSharePercent": { "value": 20, "source": "explicit" }
  },
  "clarificationQuestions": []
}
```

---

## 5. Extraction & Inference Rules

1. **`explicit`:** Assigned only when the user directly states the value or a direct numeric figure (e.g., `"around 40%"` → `40`, `source: "explicit"`).
2. **`inferred`:** Assigned when the user clearly implies a categorical field without naming the exact enum/provider (e.g., `"customer-support requests"` → `taskType: "chat"`, `source: "inferred"`; `"using GPT-5.4"` without naming OpenAI → `currentProvider: "openai"`, `source: "inferred"`). All inferred fields are visibly badged in the review UI for confirmation.
3. **`missing`:** Assigned (`value: null`) whenever a field is omitted or ambiguous. Missing numeric counts (`monthlyRequests`, `avgInputTokens`, `avgOutputTokens`, shares) are **never** fabricated.
4. **Clarification:** Whenever essential fields are missing or a model is unrecognized, `clarificationQuestions` prompts the user to supply or confirm them before applying to the workload form.

---

## 6. Validation & Failure Handling

- **Input Bounds:** Prompts `< 10` or `> 4000` characters are rejected (`400 INVALID_INPUT`) before any Gemini API call.
- **Missing API Key:** Returns `503 MISSING_API_KEY` when `GEMINI_API_KEY` is unset, without fabricating responses; the manual workload form remains fully usable.
- **Unknown / Mismatched Model:** `reconcileExtractedWorkload()` checks `getModelById()` and `isValidProviderModelPair()`. Unknown model names or mismatched provider/model pairs are cleared (`value: null`, `source: "missing"`), flagged in `invalidFields` + `warnings`, and never silently applied.
- **Malformed JSON / Schema Mismatch:** Returns `502 INVALID_LLM_JSON` or `502 INVALID_LLM_SCHEMA`.
- **Quota Exceeded, Rate Limits, Timeouts & Provider Errors:** Enforces `GEMINI_TIMEOUT_MS` (`504 TIMEOUT`), surfaces `429 RATE_LIMITED` (including Gemini `RESOURCE_EXHAUSTED` / quota exceeded errors), and translates `401/403/5xx` API errors into actionable messages (`502`) while leaving the user's existing workload form untouched.
