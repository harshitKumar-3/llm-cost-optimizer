"use client";

import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Loader2,
  MessageSquareText,
  Sparkles,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  MAX_NATURAL_LANGUAGE_PROMPT_LENGTH,
  naturalLanguageIntakeSchema,
  validateWorkloadInput,
  type WorkloadFieldErrors,
} from "@/lib/ai/intake-schema";
import {
  formatModelTierLabel,
  getDefaultModelForProvider,
  getModelsByProvider,
  getProviders,
} from "@/lib/models/pricing-registry";
import { cn } from "@/lib/utils/cn";
import type {
  FieldExtractionSource,
  ProviderId,
  QualityRequirement,
  TaskType,
  WorkloadExtractionResult,
  WorkloadFieldKey,
  WorkloadInput,
} from "@/types";

interface ExamplePrompt {
  label: string;
  text: string;
}

const EXAMPLE_PROMPTS: readonly ExamplePrompt[] = [
  {
    label: "Support Chat (Complete)",
    text: "I run 200,000 customer-support requests monthly using GPT-5.4. Each request has around 1,500 input tokens and 300 output tokens. Quality should be balanced. Around 40% of prompts repeat the same prefix and 20% can be processed in batches.",
  },
  {
    label: "Batch Extraction (Partial)",
    text: "We process 45,000 PDFs a month for data extraction using Claude Sonnet 5.6 with high quality and 80% batch eligibility.",
  },
];

interface ReviewDraft {
  currentProvider: ProviderId | "";
  currentModelId: string;
  monthlyRequests: string;
  avgInputTokens: string;
  avgOutputTokens: string;
  taskType: TaskType | "";
  qualityRequirement: QualityRequirement | "";
  repeatedPrefixSharePercent: string;
  batchEligibleSharePercent: string;
}

type ReviewSourceMap = Record<WorkloadFieldKey, FieldExtractionSource | "edited">;

function buildReviewDraft(extraction: WorkloadExtractionResult): ReviewDraft {
  const f = extraction.fields;
  return {
    currentProvider: f.currentProvider.value ?? "",
    currentModelId: f.currentModelId.value ?? "",
    monthlyRequests:
      f.monthlyRequests.value !== null ? String(f.monthlyRequests.value) : "",
    avgInputTokens:
      f.avgInputTokens.value !== null ? String(f.avgInputTokens.value) : "",
    avgOutputTokens:
      f.avgOutputTokens.value !== null ? String(f.avgOutputTokens.value) : "",
    taskType: f.taskType.value ?? "",
    qualityRequirement: f.qualityRequirement.value ?? "",
    repeatedPrefixSharePercent:
      f.repeatedPrefixSharePercent.value !== null
        ? String(f.repeatedPrefixSharePercent.value)
        : "",
    batchEligibleSharePercent:
      f.batchEligibleSharePercent.value !== null
        ? String(f.batchEligibleSharePercent.value)
        : "",
  };
}

function buildReviewSources(
  extraction: WorkloadExtractionResult,
): ReviewSourceMap {
  const f = extraction.fields;
  return {
    currentProvider: f.currentProvider.source,
    currentModelId: f.currentModelId.source,
    monthlyRequests: f.monthlyRequests.source,
    avgInputTokens: f.avgInputTokens.source,
    avgOutputTokens: f.avgOutputTokens.source,
    taskType: f.taskType.source,
    qualityRequirement: f.qualityRequirement.source,
    repeatedPrefixSharePercent: f.repeatedPrefixSharePercent.source,
    batchEligibleSharePercent: f.batchEligibleSharePercent.source,
  };
}

function parseReviewNumber(raw: string): number {
  if (raw.trim() === "") {
    return Number.NaN;
  }
  return Number(raw);
}

function SourceBadge({
  source,
  invalid,
}: {
  source: FieldExtractionSource | "edited";
  invalid?: boolean;
}) {
  if (invalid) {
    return <Badge variant="warning">Needs review</Badge>;
  }
  switch (source) {
    case "explicit":
      return <Badge variant="success">Explicit</Badge>;
    case "inferred":
      return <Badge variant="warning">Inferred</Badge>;
    case "missing":
      return <Badge variant="warning">Missing</Badge>;
    case "edited":
      return <Badge variant="accent">Edited</Badge>;
  }
}

interface NaturalLanguageIntakeProps {
  aiIntakeConfigured: boolean;
  onApplyExtraction: (validated: WorkloadInput) => void;
}

export function NaturalLanguageIntake({
  aiIntakeConfigured,
  onApplyExtraction,
}: NaturalLanguageIntakeProps) {
  const [prompt, setPrompt] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [extraction, setExtraction] = useState<WorkloadExtractionResult | null>(
    null,
  );
  const [reviewDraft, setReviewDraft] = useState<ReviewDraft | null>(null);
  const [reviewSources, setReviewSources] = useState<ReviewSourceMap | null>(
    null,
  );
  const [reviewErrors, setReviewErrors] = useState<WorkloadFieldErrors>({});
  const [appliedBanner, setAppliedBanner] = useState(false);

  const providers = getProviders();
  const promptLength = prompt.length;
  const isOverLimit = prompt.trim().length > MAX_NATURAL_LANGUAGE_PROMPT_LENGTH;

  async function handleAnalyze(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setAppliedBanner(false);

    const validation = naturalLanguageIntakeSchema.safeParse({ prompt });
    if (!validation.success) {
      setErrorMessage(
        validation.error.issues[0]?.message ??
          "Please enter a valid workload description.",
      );
      return;
    }

    setIsAnalyzing(true);
    try {
      const response = await fetch("/api/intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: validation.data.prompt }),
      });

      const data = (await response.json()) as {
        status?: string;
        extraction?: WorkloadExtractionResult;
        message?: string;
        retryAfterSeconds?: number;
      };

      if (!response.ok || !data.extraction) {
        const retryHeader = response.headers.get("Retry-After");
        const parsedHeaderSeconds = retryHeader ? Number(retryHeader) : NaN;
        const retryWait =
          typeof data.retryAfterSeconds === "number"
            ? data.retryAfterSeconds
            : Number.isFinite(parsedHeaderSeconds) && parsedHeaderSeconds > 0
              ? Math.ceil(parsedHeaderSeconds)
              : null;

        const baseMessage =
          data.message ??
          "Unable to extract workload parameters. You can continue using the manual workload form below.";
        const hasWaitHint = /retry|wait/i.test(baseMessage);

        setErrorMessage(
          retryWait && !hasWaitHint
            ? `${baseMessage} Wait about ${retryWait}s before retrying.`
            : baseMessage,
        );
        return;
      }

      setExtraction(data.extraction);
      setReviewDraft(buildReviewDraft(data.extraction));
      setReviewSources(buildReviewSources(data.extraction));
      setReviewErrors(data.extraction.invalidFields ?? {});
    } catch {
      setErrorMessage(
        "Network error while contacting the AI intake endpoint. Your manual workload form remains unaffected.",
      );
    } finally {
      setIsAnalyzing(false);
    }
  }

  function updateReviewField<K extends keyof ReviewDraft>(
    key: K,
    value: ReviewDraft[K],
  ) {
    if (!reviewDraft || !reviewSources) {
      return;
    }
    setReviewDraft({ ...reviewDraft, [key]: value });
    setReviewSources({ ...reviewSources, [key]: "edited" });
    setReviewErrors((prev) => ({ ...prev, [key]: undefined }));
  }

  function handleReviewProviderChange(nextProvider: ProviderId | "") {
    if (!reviewDraft || !reviewSources) {
      return;
    }
    const defaultModel = nextProvider
      ? getDefaultModelForProvider(nextProvider)
      : undefined;
    setReviewDraft({
      ...reviewDraft,
      currentProvider: nextProvider,
      currentModelId: defaultModel?.id ?? "",
    });
    setReviewSources({
      ...reviewSources,
      currentProvider: "edited",
      currentModelId: "edited",
    });
    setReviewErrors((prev) => ({
      ...prev,
      currentProvider: undefined,
      currentModelId: undefined,
    }));
  }

  function handleApplyToForm() {
    if (!reviewDraft) {
      return;
    }

    const candidate = {
      currentProvider: reviewDraft.currentProvider,
      currentModelId: reviewDraft.currentModelId,
      monthlyRequests: parseReviewNumber(reviewDraft.monthlyRequests),
      avgInputTokens: parseReviewNumber(reviewDraft.avgInputTokens),
      avgOutputTokens: parseReviewNumber(reviewDraft.avgOutputTokens),
      taskType: reviewDraft.taskType,
      qualityRequirement: reviewDraft.qualityRequirement,
      repeatedPrefixSharePercent: parseReviewNumber(
        reviewDraft.repeatedPrefixSharePercent,
      ),
      batchEligibleSharePercent: parseReviewNumber(
        reviewDraft.batchEligibleSharePercent,
      ),
    };

    const result = validateWorkloadInput(candidate);
    if (!result.success) {
      setReviewErrors(result.fieldErrors);
      return;
    }

    setReviewErrors({});
    setExtraction(null);
    setReviewDraft(null);
    setReviewSources(null);
    setAppliedBanner(true);
    onApplyExtraction(result.data);
  }

  function handleDiscardReview() {
    setExtraction(null);
    setReviewDraft(null);
    setReviewSources(null);
    setReviewErrors({});
  }

  const reviewModels =
    reviewDraft && reviewDraft.currentProvider
      ? getModelsByProvider(reviewDraft.currentProvider)
      : [];

  return (
    <Card id="ai-workload-intake">
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <CardTitle>Describe your workload</CardTitle>
          </div>
          <CardDescription>
            Paste a plain-English description to pre-fill parameters for review.
            Cost math remains 100% deterministic.
          </CardDescription>
        </div>
        <Badge variant={aiIntakeConfigured ? "success" : "neutral"}>
          {aiIntakeConfigured ? "AI Ready" : "API Key Pending"}
        </Badge>
      </CardHeader>

      <CardContent className="space-y-4">
        {!aiIntakeConfigured ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
            <strong className="font-medium text-slate-800">
              AI extraction is unconfigured on the server
            </strong>{" "}
            (<code>GEMINI_API_KEY</code> not set). You can configure a free-tier
            Gemini Developer API key in <code>.env.local</code> or use the manual
            workload form below.
          </div>
        ) : null}

        <form onSubmit={handleAnalyze} className="space-y-3" noValidate>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-slate-500">
              Examples:
            </span>
            {EXAMPLE_PROMPTS.map((example) => (
              <button
                key={example.label}
                type="button"
                onClick={() => {
                  setPrompt(example.text);
                  setErrorMessage(null);
                  setAppliedBanner(false);
                }}
                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
              >
                {example.label}
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="nl-workload-prompt" className="sr-only">
              Plain-English workload description
            </label>
            <textarea
              id="nl-workload-prompt"
              rows={4}
              value={prompt}
              onChange={(e) => {
                setPrompt(e.target.value);
                if (errorMessage) {
                  setErrorMessage(null);
                }
              }}
              placeholder="I run 200,000 customer-support requests monthly using GPT-5.4. Each request has around 1,500 input tokens and 300 output tokens. Quality should be balanced. Around 40% of prompts repeat the same prefix and 20% can be processed in batches."
              aria-describedby="nl-prompt-meta"
              className={cn(
                "w-full rounded-lg border bg-white px-3 py-2.5 text-xs leading-relaxed text-slate-900 shadow-2xs placeholder:text-slate-400 focus:border-indigo-500 focus:outline-2 focus:outline-indigo-500/20",
                isOverLimit ? "border-rose-400" : "border-slate-300",
              )}
            />
            <div
              id="nl-prompt-meta"
              className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
            >
              <a
                href="#workload-intake"
                className="text-slate-500 underline-offset-2 hover:text-slate-800 hover:underline"
              >
                Or enter parameters manually below
              </a>
              <span
                className={cn(
                  "font-mono",
                  isOverLimit ? "font-semibold text-rose-600" : "text-slate-500",
                )}
              >
                {promptLength} / {MAX_NATURAL_LANGUAGE_PROMPT_LENGTH} chars
              </span>
            </div>
          </div>

          {errorMessage ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
                aria-hidden="true"
              />
              <span>{errorMessage}</span>
            </div>
          ) : null}

          {appliedBanner ? (
            <div
              role="status"
              className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800"
            >
              <CheckCircle2
                className="h-4 w-4 shrink-0 text-emerald-600"
                aria-hidden="true"
              />
              <span>
                Reviewed workload applied to the form and live cost calculation
                updated.
              </span>
            </div>
          ) : null}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isAnalyzing}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              {isAnalyzing ? (
                <>
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                  <span>Analyzing description...</span>
                </>
              ) : (
                <>
                  <MessageSquareText
                    className="h-3.5 w-3.5"
                    aria-hidden="true"
                  />
                  <span>Analyze Description</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Editable Extraction Review Workflow */}
        {extraction && reviewDraft && reviewSources ? (
          <div
            role="region"
            aria-label="Review extracted workload fields"
            className="space-y-4 rounded-xl border border-indigo-200 bg-indigo-50/35 p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-indigo-100 pb-3">
              <div>
                <h3 className="text-xs font-semibold text-slate-900">
                  Review Extracted Parameters
                </h3>
                <p className="text-[11px] text-slate-600">
                  Verify inferred or missing fields before applying to your
                  workload form. Model: <code>{extraction.modelUsed}</code>
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {extraction.inferredFields.length > 0 ? (
                  <Badge variant="warning">
                    {extraction.inferredFields.length} Inferred
                  </Badge>
                ) : null}
                {extraction.missingFields.length > 0 ? (
                  <Badge variant="warning">
                    {extraction.missingFields.length} Missing
                  </Badge>
                ) : null}
              </div>
            </div>

            {extraction.warnings.length > 0 ? (
              <div className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-950">
                {extraction.warnings.map((warning) => (
                  <p key={warning}>{warning}</p>
                ))}
              </div>
            ) : null}

            {extraction.clarificationQuestions.length > 0 ? (
              <div className="space-y-1 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-[11px] text-slate-700">
                <p className="font-semibold text-slate-900">
                  Clarification needed for missing/ambiguous items:
                </p>
                <ul className="list-disc space-y-0.5 pl-4">
                  {extraction.clarificationQuestions.map((question) => (
                    <li key={question}>{question}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {/* Provider */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <label
                    htmlFor="review-provider"
                    className="text-[11px] font-medium text-slate-800"
                  >
                    Provider
                  </label>
                  <SourceBadge
                    source={reviewSources.currentProvider}
                    invalid={Boolean(reviewErrors.currentProvider)}
                  />
                </div>
                <select
                  id="review-provider"
                  value={reviewDraft.currentProvider}
                  onChange={(e) =>
                    handleReviewProviderChange(
                      e.target.value as ProviderId | "",
                    )
                  }
                  className={cn(
                    "w-full rounded-md border bg-white px-2.5 py-1.5 text-xs text-slate-900",
                    reviewErrors.currentProvider ||
                      reviewSources.currentProvider === "missing"
                      ? "border-amber-400"
                      : "border-slate-300",
                  )}
                >
                  <option value="">Select provider...</option>
                  {providers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                {reviewErrors.currentProvider ? (
                  <p className="text-[11px] text-rose-600">
                    {reviewErrors.currentProvider}
                  </p>
                ) : extraction.fields.currentProvider.note ? (
                  <p className="text-[10px] text-slate-500">
                    {extraction.fields.currentProvider.note}
                  </p>
                ) : null}
              </div>

              {/* Model */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <label
                    htmlFor="review-model"
                    className="text-[11px] font-medium text-slate-800"
                  >
                    Model
                  </label>
                  <SourceBadge
                    source={reviewSources.currentModelId}
                    invalid={Boolean(reviewErrors.currentModelId)}
                  />
                </div>
                <select
                  id="review-model"
                  value={reviewDraft.currentModelId}
                  onChange={(e) =>
                    updateReviewField("currentModelId", e.target.value)
                  }
                  disabled={!reviewDraft.currentProvider}
                  className={cn(
                    "w-full rounded-md border bg-white px-2.5 py-1.5 text-xs text-slate-900 disabled:bg-slate-100",
                    reviewErrors.currentModelId ||
                      reviewSources.currentModelId === "missing"
                      ? "border-amber-400"
                      : "border-slate-300",
                  )}
                >
                  <option value="">Select model...</option>
                  {reviewModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.displayName} ({formatModelTierLabel(m.tier)})
                    </option>
                  ))}
                </select>
                {reviewErrors.currentModelId ? (
                  <p className="text-[11px] text-rose-600">
                    {reviewErrors.currentModelId}
                  </p>
                ) : extraction.fields.currentModelId.note ? (
                  <p className="text-[10px] text-slate-500">
                    {extraction.fields.currentModelId.note}
                  </p>
                ) : null}
              </div>

              {/* Monthly Requests */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <label
                    htmlFor="review-requests"
                    className="text-[11px] font-medium text-slate-800"
                  >
                    Requests / Month
                  </label>
                  <SourceBadge
                    source={reviewSources.monthlyRequests}
                    invalid={Boolean(reviewErrors.monthlyRequests)}
                  />
                </div>
                <input
                  id="review-requests"
                  type="number"
                  min={1}
                  value={reviewDraft.monthlyRequests}
                  onChange={(e) =>
                    updateReviewField("monthlyRequests", e.target.value)
                  }
                  placeholder="Required"
                  className={cn(
                    "w-full rounded-md border bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900",
                    reviewErrors.monthlyRequests ||
                      reviewSources.monthlyRequests === "missing"
                      ? "border-amber-400"
                      : "border-slate-300",
                  )}
                />
                {reviewErrors.monthlyRequests ? (
                  <p className="text-[11px] text-rose-600">
                    {reviewErrors.monthlyRequests}
                  </p>
                ) : null}
              </div>

              {/* Avg Input Tokens */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <label
                    htmlFor="review-input-tokens"
                    className="text-[11px] font-medium text-slate-800"
                  >
                    Avg Input Tokens
                  </label>
                  <SourceBadge
                    source={reviewSources.avgInputTokens}
                    invalid={Boolean(reviewErrors.avgInputTokens)}
                  />
                </div>
                <input
                  id="review-input-tokens"
                  type="number"
                  min={1}
                  value={reviewDraft.avgInputTokens}
                  onChange={(e) =>
                    updateReviewField("avgInputTokens", e.target.value)
                  }
                  placeholder="Required"
                  className={cn(
                    "w-full rounded-md border bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900",
                    reviewErrors.avgInputTokens ||
                      reviewSources.avgInputTokens === "missing"
                      ? "border-amber-400"
                      : "border-slate-300",
                  )}
                />
                {reviewErrors.avgInputTokens ? (
                  <p className="text-[11px] text-rose-600">
                    {reviewErrors.avgInputTokens}
                  </p>
                ) : null}
              </div>

              {/* Avg Output Tokens */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <label
                    htmlFor="review-output-tokens"
                    className="text-[11px] font-medium text-slate-800"
                  >
                    Avg Output Tokens
                  </label>
                  <SourceBadge
                    source={reviewSources.avgOutputTokens}
                    invalid={Boolean(reviewErrors.avgOutputTokens)}
                  />
                </div>
                <input
                  id="review-output-tokens"
                  type="number"
                  min={0}
                  value={reviewDraft.avgOutputTokens}
                  onChange={(e) =>
                    updateReviewField("avgOutputTokens", e.target.value)
                  }
                  placeholder="Required (0+)"
                  className={cn(
                    "w-full rounded-md border bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900",
                    reviewErrors.avgOutputTokens ||
                      reviewSources.avgOutputTokens === "missing"
                      ? "border-amber-400"
                      : "border-slate-300",
                  )}
                />
                {reviewErrors.avgOutputTokens ? (
                  <p className="text-[11px] text-rose-600">
                    {reviewErrors.avgOutputTokens}
                  </p>
                ) : null}
              </div>

              {/* Task Type */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <label
                    htmlFor="review-task-type"
                    className="text-[11px] font-medium text-slate-800"
                  >
                    Task Type
                  </label>
                  <SourceBadge
                    source={reviewSources.taskType}
                    invalid={Boolean(reviewErrors.taskType)}
                  />
                </div>
                <select
                  id="review-task-type"
                  value={reviewDraft.taskType}
                  onChange={(e) =>
                    updateReviewField(
                      "taskType",
                      e.target.value as TaskType | "",
                    )
                  }
                  className={cn(
                    "w-full rounded-md border bg-white px-2.5 py-1.5 text-xs text-slate-900",
                    reviewErrors.taskType || reviewSources.taskType === "missing"
                      ? "border-amber-400"
                      : "border-slate-300",
                  )}
                >
                  <option value="">Select task type...</option>
                  <option value="chat">Chat</option>
                  <option value="coding">Coding</option>
                  <option value="summarization">Summarization</option>
                  <option value="extraction">Extraction</option>
                  <option value="classification">Classification</option>
                  <option value="other">Other</option>
                </select>
                {reviewErrors.taskType ? (
                  <p className="text-[11px] text-rose-600">
                    {reviewErrors.taskType}
                  </p>
                ) : extraction.fields.taskType.note ? (
                  <p className="text-[10px] text-slate-500">
                    {extraction.fields.taskType.note}
                  </p>
                ) : null}
              </div>

              {/* Quality Requirement */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <label
                    htmlFor="review-quality"
                    className="text-[11px] font-medium text-slate-800"
                  >
                    Quality Requirement
                  </label>
                  <SourceBadge
                    source={reviewSources.qualityRequirement}
                    invalid={Boolean(reviewErrors.qualityRequirement)}
                  />
                </div>
                <select
                  id="review-quality"
                  value={reviewDraft.qualityRequirement}
                  onChange={(e) =>
                    updateReviewField(
                      "qualityRequirement",
                      e.target.value as QualityRequirement | "",
                    )
                  }
                  className={cn(
                    "w-full rounded-md border bg-white px-2.5 py-1.5 text-xs text-slate-900",
                    reviewErrors.qualityRequirement ||
                      reviewSources.qualityRequirement === "missing"
                      ? "border-amber-400"
                      : "border-slate-300",
                  )}
                >
                  <option value="">Select quality...</option>
                  <option value="high">High</option>
                  <option value="balanced">Balanced</option>
                  <option value="cost-efficient">Cost-efficient</option>
                </select>
                {reviewErrors.qualityRequirement ? (
                  <p className="text-[11px] text-rose-600">
                    {reviewErrors.qualityRequirement}
                  </p>
                ) : null}
              </div>

              {/* Repeated Prefix % */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <label
                    htmlFor="review-prefix-share"
                    className="text-[11px] font-medium text-slate-800"
                  >
                    Repeated-Prefix %
                  </label>
                  <SourceBadge
                    source={reviewSources.repeatedPrefixSharePercent}
                    invalid={Boolean(reviewErrors.repeatedPrefixSharePercent)}
                  />
                </div>
                <input
                  id="review-prefix-share"
                  type="number"
                  min={0}
                  max={100}
                  value={reviewDraft.repeatedPrefixSharePercent}
                  onChange={(e) =>
                    updateReviewField(
                      "repeatedPrefixSharePercent",
                      e.target.value,
                    )
                  }
                  placeholder="0–100"
                  className={cn(
                    "w-full rounded-md border bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900",
                    reviewErrors.repeatedPrefixSharePercent ||
                      reviewSources.repeatedPrefixSharePercent === "missing"
                      ? "border-amber-400"
                      : "border-slate-300",
                  )}
                />
                {reviewErrors.repeatedPrefixSharePercent ? (
                  <p className="text-[11px] text-rose-600">
                    {reviewErrors.repeatedPrefixSharePercent}
                  </p>
                ) : null}
              </div>

              {/* Batch Eligible % */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <label
                    htmlFor="review-batch-share"
                    className="text-[11px] font-medium text-slate-800"
                  >
                    Batch-Eligible %
                  </label>
                  <SourceBadge
                    source={reviewSources.batchEligibleSharePercent}
                    invalid={Boolean(reviewErrors.batchEligibleSharePercent)}
                  />
                </div>
                <input
                  id="review-batch-share"
                  type="number"
                  min={0}
                  max={100}
                  value={reviewDraft.batchEligibleSharePercent}
                  onChange={(e) =>
                    updateReviewField(
                      "batchEligibleSharePercent",
                      e.target.value,
                    )
                  }
                  placeholder="0–100"
                  className={cn(
                    "w-full rounded-md border bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900",
                    reviewErrors.batchEligibleSharePercent ||
                      reviewSources.batchEligibleSharePercent === "missing"
                      ? "border-amber-400"
                      : "border-slate-300",
                  )}
                />
                {reviewErrors.batchEligibleSharePercent ? (
                  <p className="text-[11px] text-rose-600">
                    {reviewErrors.batchEligibleSharePercent}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-indigo-100 pt-3">
              <button
                type="button"
                onClick={handleDiscardReview}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Discard</span>
              </button>
              <button
                type="button"
                onClick={handleApplyToForm}
                className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Apply to workload form</span>
              </button>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
