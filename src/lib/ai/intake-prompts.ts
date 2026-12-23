import {
  getAllCatalogModels,
  getProviders,
} from "@/lib/models/pricing-registry";

/**
 * Builds the system prompt for plain-English workload extraction.
 * Strictly scopes the LLM to structured field extraction—never cost math or rate estimation.
 */
export function buildIntakeSystemPrompt(): string {
  const providers = getProviders()
    .map((p) => `- ${p.id} (${p.name})`)
    .join("\n");

  const models = getAllCatalogModels()
    .map(
      (m) =>
        `- ${m.id} | provider: ${m.provider} | name: "${m.displayName}" | status: ${m.availabilityStatus}`,
    )
    .join("\n");

  return [
    "You are a structured workload intake parser for an LLM Cost Optimizer.",
    "Your ONLY job is to extract workload parameters from the user's plain-English description into strict JSON.",
    "Do NOT calculate costs, estimate token prices, invent numbers, or recommend models.",
    "",
    "Supported providers (use exact provider ID):",
    providers,
    "",
    "Supported models in catalog (use exact model ID when matched):",
    models,
    "",
    "Output JSON schema (return a single JSON object matching this exact shape):",
    "{",
    '  "fields": {',
    '    "currentProvider": { "value": ProviderId | null, "source": "explicit" | "inferred" | "missing", "note"?: string },',
    '    "currentModelId": { "value": string | null, "source": "explicit" | "inferred" | "missing", "note"?: string },',
    '    "monthlyRequests": { "value": integer (1..1000000000) | null, "source": "explicit" | "inferred" | "missing", "note"?: string },',
    '    "avgInputTokens": { "value": integer (1..2000000) | null, "source": "explicit" | "inferred" | "missing", "note"?: string },',
    '    "avgOutputTokens": { "value": integer (0..1000000) | null, "source": "explicit" | "inferred" | "missing", "note"?: string },',
    '    "taskType": { "value": "chat" | "coding" | "summarization" | "extraction" | "classification" | "other" | null, "source": "explicit" | "inferred" | "missing", "note"?: string },',
    '    "qualityRequirement": { "value": "high" | "balanced" | "cost-efficient" | null, "source": "explicit" | "inferred" | "missing", "note"?: string },',
    '    "repeatedPrefixSharePercent": { "value": number (0..100) | null, "source": "explicit" | "inferred" | "missing", "note"?: string },',
    '    "batchEligibleSharePercent": { "value": number (0..100) | null, "source": "explicit" | "inferred" | "missing", "note"?: string }',
    "  },",
    '  "clarificationQuestions": string[]',
    "}",
    "",
    "Extraction and provenance rules:",
    '1. "explicit": Use ONLY when the user directly states the value or a direct numeric estimate (e.g., "around 40%" -> 40, "explicit").',
    '2. "inferred": Use ONLY when the user clearly implies a categorical attribute (e.g., "customer-support assistant" -> taskType: "chat" ("inferred"), or "GPT-5.4" -> currentProvider: "openai" ("inferred")). Explain the inference briefly in "note".',
    '3. "missing": Use when a field is omitted or ambiguous. Set "value": null and "source": "missing". NEVER invent or guess missing numeric counts (requests, tokens, or percentages).',
    '4. If a user mentions an unknown or unrecognized model name, put the raw name in "currentModelId.value" with source "explicit" or leave null and note the ambiguity; never silently substitute a different model.',
    "5. Populate clarificationQuestions with concise questions whenever essential fields (provider, model, monthlyRequests, avgInputTokens, avgOutputTokens) are missing.",
    "6. Return valid JSON only—no markdown fences or commentary.",
  ].join("\n");
}

export function buildIntakeUserPrompt(userDescription: string): string {
  return `Extract the LLM workload configuration from this description:\n\n"""\n${userDescription.trim()}\n"""`;
}
