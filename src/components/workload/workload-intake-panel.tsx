"use client";

import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ModelDetailsCard } from "@/components/workload/model-details-card";
import {
  DEFAULT_WORKLOAD_INPUT,
  validateWorkloadInput,
  type WorkloadFieldErrors,
  type WorkloadFieldName,
} from "@/lib/ai/intake-schema";
import {
  formatModelTierLabel,
  getDefaultModelForProvider,
  getModelsByProvider,
  getProviders,
} from "@/lib/models/pricing-registry";
import { cn } from "@/lib/utils/cn";
import { formatInteger } from "@/lib/utils/format";
import type {
  ProviderId,
  QualityRequirement,
  TaskType,
  WorkloadInput,
} from "@/types";

interface WorkloadFormDraft {
  currentProvider: ProviderId;
  currentModelId: string;
  monthlyRequests: string;
  avgInputTokens: string;
  avgOutputTokens: string;
  taskType: TaskType;
  qualityRequirement: QualityRequirement;
  repeatedPrefixSharePercent: string;
  batchEligibleSharePercent: string;
}

const TASK_TYPE_OPTIONS: ReadonlyArray<{ value: TaskType; label: string }> = [
  { value: "chat", label: "Chat" },
  { value: "coding", label: "Coding" },
  { value: "summarization", label: "Summarization" },
  { value: "extraction", label: "Extraction" },
  { value: "classification", label: "Classification" },
  { value: "other", label: "Other" },
];

const QUALITY_OPTIONS: ReadonlyArray<{
  value: QualityRequirement;
  label: string;
  hint: string;
}> = [
  {
    value: "high",
    label: "High",
    hint: "Frontier accuracy & complex reasoning",
  },
  {
    value: "balanced",
    label: "Balanced",
    hint: "Production quality & predictable latency",
  },
  {
    value: "cost-efficient",
    label: "Cost-efficient",
    hint: "High-volume & budget-first execution",
  },
];

function toDraft(input: WorkloadInput): WorkloadFormDraft {
  return {
    currentProvider: input.currentProvider,
    currentModelId: input.currentModelId,
    monthlyRequests: String(input.monthlyRequests),
    avgInputTokens: String(input.avgInputTokens),
    avgOutputTokens: String(input.avgOutputTokens),
    taskType: input.taskType,
    qualityRequirement: input.qualityRequirement,
    repeatedPrefixSharePercent: String(input.repeatedPrefixSharePercent),
    batchEligibleSharePercent: String(input.batchEligibleSharePercent),
  };
}

function parseNumericField(raw: string): number {
  if (raw.trim() === "") {
    return Number.NaN;
  }
  return Number(raw);
}

function toCandidateInput(draft: WorkloadFormDraft): WorkloadInput {
  return {
    currentProvider: draft.currentProvider,
    currentModelId: draft.currentModelId,
    monthlyRequests: parseNumericField(draft.monthlyRequests),
    avgInputTokens: parseNumericField(draft.avgInputTokens),
    avgOutputTokens: parseNumericField(draft.avgOutputTokens),
    taskType: draft.taskType,
    qualityRequirement: draft.qualityRequirement,
    repeatedPrefixSharePercent: parseNumericField(
      draft.repeatedPrefixSharePercent,
    ),
    batchEligibleSharePercent: parseNumericField(
      draft.batchEligibleSharePercent,
    ),
  };
}

interface WorkloadIntakePanelProps {
  initialValues: WorkloadInput;
  restoredFromStorage: boolean;
  onDraftChange: (validDraft: WorkloadInput) => void;
  onInvalidDraft?: () => void;
  onSubmitWorkload: (validated: WorkloadInput) => void;
  onResetConfirm: () => void;
}

export function WorkloadIntakePanel({
  initialValues,
  restoredFromStorage,
  onDraftChange,
  onInvalidDraft,
  onSubmitWorkload,
  onResetConfirm,
}: WorkloadIntakePanelProps) {
  const [draft, setDraft] = useState<WorkloadFormDraft>(() =>
    toDraft(initialValues),
  );
  const [fieldErrors, setFieldErrors] = useState<WorkloadFieldErrors>({});
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [lastSubmittedNotice, setLastSubmittedNotice] = useState(false);

  const providers = getProviders();
  const providerModels = getModelsByProvider(draft.currentProvider);

  function updateDraft(
    nextDraft: WorkloadFormDraft,
    editedField?: WorkloadFieldName,
  ) {
    setDraft(nextDraft);
    setLastSubmittedNotice(false);
    const validation = validateWorkloadInput(toCandidateInput(nextDraft));
    if (validation.success) {
      setFieldErrors({});
      onDraftChange(validation.data);
    } else {
      if (editedField && validation.fieldErrors[editedField]) {
        setFieldErrors((prev) => ({
          ...prev,
          [editedField]: validation.fieldErrors[editedField],
        }));
      }
      onInvalidDraft?.();
    }
  }

  function handleProviderChange(nextProvider: ProviderId) {
    const defaultModel = getDefaultModelForProvider(nextProvider);
    const nextDraft: WorkloadFormDraft = {
      ...draft,
      currentProvider: nextProvider,
      currentModelId: defaultModel?.id ?? "",
    };
    setFieldErrors((prev) => ({
      ...prev,
      currentProvider: undefined,
      currentModelId: undefined,
    }));
    updateDraft(nextDraft);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setConfirmingReset(false);

    const candidate = toCandidateInput(draft);
    const result = validateWorkloadInput(candidate);
    if (!result.success) {
      setFieldErrors(result.fieldErrors);
      setLastSubmittedNotice(false);
      return;
    }

    setFieldErrors({});
    setLastSubmittedNotice(true);
    onSubmitWorkload(result.data);
  }

  function handleConfirmReset() {
    const defaultDraft = toDraft(DEFAULT_WORKLOAD_INPUT);
    setDraft(defaultDraft);
    setFieldErrors({});
    setConfirmingReset(false);
    setLastSubmittedNotice(false);
    onResetConfirm();
  }

  const parsedMonthlyRequests = parseNumericField(draft.monthlyRequests);
  const repeatedPrefixClamped = Number.isFinite(
    parseNumericField(draft.repeatedPrefixSharePercent),
  )
    ? Math.min(
        100,
        Math.max(0, parseNumericField(draft.repeatedPrefixSharePercent)),
      )
    : 0;
  const batchShareClamped = Number.isFinite(
    parseNumericField(draft.batchEligibleSharePercent),
  )
    ? Math.min(
        100,
        Math.max(0, parseNumericField(draft.batchEligibleSharePercent)),
      )
    : 0;

  return (
    <Card id="workload-intake">
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <SlidersHorizontal
              className="h-4 w-4 text-indigo-600"
              aria-hidden="true"
            />
            <CardTitle>Workload Configuration</CardTitle>
          </div>
          <CardDescription>
            Define your current model, monthly volume, and prompt characteristics
            for spend modeling.
          </CardDescription>
        </div>
        <Badge variant={restoredFromStorage ? "success" : "neutral"}>
          {restoredFromStorage ? "Restored from browser" : "Starter defaults"}
        </Badge>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSubmit} noValidate className="space-y-7">
          {Object.keys(fieldErrors).length > 0 ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-800"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold">
                  Please review highlighted workload inputs
                </p>
                <p className="mt-0.5 text-rose-700">
                  Correct the validation errors below before submitting your
                  workload profile.
                </p>
              </div>
            </div>
          ) : null}

          {/* 1. Current LLM Configuration */}
          <fieldset className="space-y-4">
            <div className="border-b border-slate-100 pb-2">
              <legend className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                1. Current LLM Configuration
              </legend>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="current-provider"
                  className="block text-xs font-medium text-slate-800"
                >
                  Current Provider
                </label>
                <select
                  id="current-provider"
                  name="currentProvider"
                  value={draft.currentProvider}
                  onChange={(e) =>
                    handleProviderChange(e.target.value as ProviderId)
                  }
                  aria-invalid={Boolean(fieldErrors.currentProvider)}
                  aria-describedby={
                    fieldErrors.currentProvider
                      ? "current-provider-error"
                      : "current-provider-hint"
                  }
                  className={cn(
                    "w-full rounded-lg border bg-white px-3 py-2 text-xs text-slate-900 shadow-2xs transition-colors focus:border-indigo-500 focus:outline-2 focus:outline-offset-0 focus:outline-indigo-500/20",
                    fieldErrors.currentProvider
                      ? "border-rose-400"
                      : "border-slate-300",
                  )}
                >
                  {providers.map((provider) => (
                    <option key={provider.id} value={provider.id}>
                      {provider.name} — {provider.categoryLabel}
                    </option>
                  ))}
                </select>
                {fieldErrors.currentProvider ? (
                  <p
                    id="current-provider-error"
                    className="text-[11px] font-medium text-rose-600"
                  >
                    {fieldErrors.currentProvider}
                  </p>
                ) : (
                  <p
                    id="current-provider-hint"
                    className="text-[11px] text-slate-500"
                  >
                    Choose your current API provider or hosted model platform.
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="current-model"
                  className="block text-xs font-medium text-slate-800"
                >
                  Current Model
                </label>
                <select
                  id="current-model"
                  name="currentModelId"
                  value={draft.currentModelId}
                  onChange={(e) => {
                    setFieldErrors((prev) => ({
                      ...prev,
                      currentModelId: undefined,
                    }));
                    updateDraft({ ...draft, currentModelId: e.target.value });
                  }}
                  aria-invalid={Boolean(fieldErrors.currentModelId)}
                  aria-describedby={
                    fieldErrors.currentModelId
                      ? "current-model-error"
                      : "current-model-hint"
                  }
                  className={cn(
                    "w-full rounded-lg border bg-white px-3 py-2 text-xs text-slate-900 shadow-2xs transition-colors focus:border-indigo-500 focus:outline-2 focus:outline-offset-0 focus:outline-indigo-500/20",
                    fieldErrors.currentModelId
                      ? "border-rose-400"
                      : "border-slate-300",
                  )}
                >
                  {providerModels.map((model) => {
                    const statusSuffix =
                      model.availabilityStatus === "deprecated"
                        ? " · Deprecated"
                        : model.availabilityStatus === "unavailable"
                          ? " · Unavailable"
                          : model.availabilityStatus === "preview"
                            ? " · Preview"
                            : "";
                    return (
                      <option key={model.id} value={model.id}>
                        {model.displayName} ({formatModelTierLabel(model.tier)}
                        {statusSuffix})
                      </option>
                    );
                  })}
                </select>
                {fieldErrors.currentModelId ? (
                  <p
                    id="current-model-error"
                    className="text-[11px] font-medium text-rose-600"
                  >
                    {fieldErrors.currentModelId}
                  </p>
                ) : (
                  <p
                    id="current-model-hint"
                    className="text-[11px] text-slate-500"
                  >
                    Models update automatically based on the selected provider.
                  </p>
                )}
              </div>
            </div>

            <ModelDetailsCard
              providerId={draft.currentProvider}
              modelId={draft.currentModelId}
            />
          </fieldset>

          {/* 2. Usage Volume */}
          <fieldset className="space-y-4">
            <div className="border-b border-slate-100 pb-2">
              <legend className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                2. Usage Volume
              </legend>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="monthly-requests"
                  className="block text-xs font-medium text-slate-800"
                >
                  Requests per Month
                </label>
                <input
                  id="monthly-requests"
                  name="monthlyRequests"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={1_000_000_000}
                  step={1}
                  placeholder="e.g. 10000"
                  value={draft.monthlyRequests}
                  onChange={(e) => {
                    setFieldErrors((prev) => ({
                      ...prev,
                      monthlyRequests: undefined,
                    }));
                    updateDraft(
                      { ...draft, monthlyRequests: e.target.value },
                      "monthlyRequests",
                    );
                  }}
                  aria-invalid={Boolean(fieldErrors.monthlyRequests)}
                  aria-describedby={
                    fieldErrors.monthlyRequests
                      ? "monthly-requests-error"
                      : "monthly-requests-hint"
                  }
                  className={cn(
                    "w-full rounded-lg border bg-white px-3 py-2 font-mono text-xs text-slate-900 shadow-2xs transition-colors focus:border-indigo-500 focus:outline-2 focus:outline-offset-0 focus:outline-indigo-500/20",
                    fieldErrors.monthlyRequests
                      ? "border-rose-400"
                      : "border-slate-300",
                  )}
                />
                {fieldErrors.monthlyRequests ? (
                  <p
                    id="monthly-requests-error"
                    className="text-[11px] font-medium text-rose-600"
                  >
                    {fieldErrors.monthlyRequests}
                  </p>
                ) : (
                  <p
                    id="monthly-requests-hint"
                    className="text-[11px] text-slate-500"
                  >
                    {Number.isFinite(parsedMonthlyRequests) &&
                    parsedMonthlyRequests >= 1
                      ? `${formatInteger(parsedMonthlyRequests)} requests / 30d`
                      : "Minimum 1 request per month."}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="avg-input-tokens"
                  className="block text-xs font-medium text-slate-800"
                >
                  Avg Input Tokens / Request
                </label>
                <input
                  id="avg-input-tokens"
                  name="avgInputTokens"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={2_000_000}
                  step={1}
                  placeholder="e.g. 800"
                  value={draft.avgInputTokens}
                  onChange={(e) => {
                    setFieldErrors((prev) => ({
                      ...prev,
                      avgInputTokens: undefined,
                    }));
                    updateDraft(
                      { ...draft, avgInputTokens: e.target.value },
                      "avgInputTokens",
                    );
                  }}
                  aria-invalid={Boolean(fieldErrors.avgInputTokens)}
                  aria-describedby={
                    fieldErrors.avgInputTokens
                      ? "avg-input-tokens-error"
                      : "avg-input-tokens-hint"
                  }
                  className={cn(
                    "w-full rounded-lg border bg-white px-3 py-2 font-mono text-xs text-slate-900 shadow-2xs transition-colors focus:border-indigo-500 focus:outline-2 focus:outline-offset-0 focus:outline-indigo-500/20",
                    fieldErrors.avgInputTokens
                      ? "border-rose-400"
                      : "border-slate-300",
                  )}
                />
                {fieldErrors.avgInputTokens ? (
                  <p
                    id="avg-input-tokens-error"
                    className="text-[11px] font-medium text-rose-600"
                  >
                    {fieldErrors.avgInputTokens}
                  </p>
                ) : (
                  <p
                    id="avg-input-tokens-hint"
                    className="text-[11px] text-slate-500"
                  >
                    System prompt + user context tokens.
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="avg-output-tokens"
                  className="block text-xs font-medium text-slate-800"
                >
                  Avg Output Tokens / Request
                </label>
                <input
                  id="avg-output-tokens"
                  name="avgOutputTokens"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={1_000_000}
                  step={1}
                  placeholder="e.g. 250"
                  value={draft.avgOutputTokens}
                  onChange={(e) => {
                    setFieldErrors((prev) => ({
                      ...prev,
                      avgOutputTokens: undefined,
                    }));
                    updateDraft(
                      { ...draft, avgOutputTokens: e.target.value },
                      "avgOutputTokens",
                    );
                  }}
                  aria-invalid={Boolean(fieldErrors.avgOutputTokens)}
                  aria-describedby={
                    fieldErrors.avgOutputTokens
                      ? "avg-output-tokens-error"
                      : "avg-output-tokens-hint"
                  }
                  className={cn(
                    "w-full rounded-lg border bg-white px-3 py-2 font-mono text-xs text-slate-900 shadow-2xs transition-colors focus:border-indigo-500 focus:outline-2 focus:outline-offset-0 focus:outline-indigo-500/20",
                    fieldErrors.avgOutputTokens
                      ? "border-rose-400"
                      : "border-slate-300",
                  )}
                />
                {fieldErrors.avgOutputTokens ? (
                  <p
                    id="avg-output-tokens-error"
                    className="text-[11px] font-medium text-rose-600"
                  >
                    {fieldErrors.avgOutputTokens}
                  </p>
                ) : (
                  <p
                    id="avg-output-tokens-hint"
                    className="text-[11px] text-slate-500"
                  >
                    Generated completion tokens (0 or more).
                  </p>
                )}
              </div>
            </div>
          </fieldset>

          {/* 3. Workload Characteristics */}
          <fieldset className="space-y-5">
            <div className="border-b border-slate-100 pb-2">
              <legend className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                3. Workload Characteristics
              </legend>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-medium text-slate-800">
                Task Type
              </span>
              <div
                role="radiogroup"
                aria-label="Task Type"
                className="grid grid-cols-2 gap-2 sm:grid-cols-3"
              >
                {TASK_TYPE_OPTIONS.map((option) => {
                  const selected = draft.taskType === option.value;
                  return (
                    <label
                      key={option.value}
                      className={cn(
                        "flex cursor-pointer items-center justify-center rounded-lg border px-3 py-2 text-xs font-medium transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-indigo-600",
                        selected
                          ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                          : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50",
                      )}
                    >
                      <input
                        type="radio"
                        name="taskType"
                        value={option.value}
                        checked={selected}
                        onChange={() => {
                          setFieldErrors((prev) => ({
                            ...prev,
                            taskType: undefined,
                          }));
                          updateDraft({ ...draft, taskType: option.value });
                        }}
                        className="sr-only"
                      />
                      <span>{option.label}</span>
                    </label>
                  );
                })}
              </div>
              {fieldErrors.taskType ? (
                <p className="text-[11px] font-medium text-rose-600">
                  {fieldErrors.taskType}
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-medium text-slate-800">
                Quality Requirement
              </span>
              <div
                role="radiogroup"
                aria-label="Quality Requirement"
                className="grid grid-cols-1 gap-2.5 sm:grid-cols-3"
              >
                {QUALITY_OPTIONS.map((option) => {
                  const selected = draft.qualityRequirement === option.value;
                  return (
                    <label
                      key={option.value}
                      className={cn(
                        "flex cursor-pointer flex-col gap-0.5 rounded-lg border p-3 transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-indigo-600",
                        selected
                          ? "border-indigo-600 bg-indigo-50/70"
                          : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50",
                      )}
                    >
                      <input
                        type="radio"
                        name="qualityRequirement"
                        value={option.value}
                        checked={selected}
                        onChange={() => {
                          setFieldErrors((prev) => ({
                            ...prev,
                            qualityRequirement: undefined,
                          }));
                          updateDraft({
                            ...draft,
                            qualityRequirement: option.value,
                          });
                        }}
                        className="sr-only"
                      />
                      <span
                        className={cn(
                          "text-xs font-semibold",
                          selected ? "text-indigo-700" : "text-slate-900",
                        )}
                      >
                        {option.label}
                      </span>
                      <span className="text-[11px] leading-snug text-slate-500">
                        {option.hint}
                      </span>
                    </label>
                  );
                })}
              </div>
              {fieldErrors.qualityRequirement ? (
                <p className="text-[11px] font-medium text-rose-600">
                  {fieldErrors.qualityRequirement}
                </p>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="repeated-prefix-share"
                    className="text-xs font-medium text-slate-800"
                  >
                    Repeated-Prefix Share (0–100%)
                  </label>
                  <div className="flex items-center gap-1">
                    <input
                      id="repeated-prefix-share"
                      name="repeatedPrefixSharePercent"
                      type="number"
                      min={0}
                      max={100}
                      step={1}
                      value={draft.repeatedPrefixSharePercent}
                      onChange={(e) => {
                        setFieldErrors((prev) => ({
                          ...prev,
                          repeatedPrefixSharePercent: undefined,
                        }));
                        updateDraft(
                          {
                            ...draft,
                            repeatedPrefixSharePercent: e.target.value,
                          },
                          "repeatedPrefixSharePercent",
                        );
                      }}
                      aria-invalid={Boolean(
                        fieldErrors.repeatedPrefixSharePercent,
                      )}
                      aria-describedby={
                        fieldErrors.repeatedPrefixSharePercent
                          ? "repeated-prefix-error"
                          : "repeated-prefix-hint"
                      }
                      className={cn(
                        "w-16 rounded-md border bg-white px-2 py-1 text-right font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-2 focus:outline-indigo-500/20",
                        fieldErrors.repeatedPrefixSharePercent
                          ? "border-rose-400"
                          : "border-slate-300",
                      )}
                    />
                    <span className="text-xs text-slate-500">%</span>
                  </div>
                </div>
                <input
                  type="range"
                  aria-label="Repeated-Prefix Share slider"
                  min={0}
                  max={100}
                  step={1}
                  value={repeatedPrefixClamped}
                  onChange={(e) => {
                    setFieldErrors((prev) => ({
                      ...prev,
                      repeatedPrefixSharePercent: undefined,
                    }));
                    updateDraft({
                      ...draft,
                      repeatedPrefixSharePercent: e.target.value,
                    });
                  }}
                  className="h-1.5 w-full cursor-pointer accent-indigo-600"
                />
                {fieldErrors.repeatedPrefixSharePercent ? (
                  <p
                    id="repeated-prefix-error"
                    className="text-[11px] font-medium text-rose-600"
                  >
                    {fieldErrors.repeatedPrefixSharePercent}
                  </p>
                ) : (
                  <p
                    id="repeated-prefix-hint"
                    className="text-[11px] text-slate-500"
                  >
                    Share of input tokens repeated across calls (system prompts,
                    few-shot context).
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="batch-eligible-share"
                    className="text-xs font-medium text-slate-800"
                  >
                    Batch-Eligible Share (0–100%)
                  </label>
                  <div className="flex items-center gap-1">
                    <input
                      id="batch-eligible-share"
                      name="batchEligibleSharePercent"
                      type="number"
                      min={0}
                      max={100}
                      step={1}
                      value={draft.batchEligibleSharePercent}
                      onChange={(e) => {
                        setFieldErrors((prev) => ({
                          ...prev,
                          batchEligibleSharePercent: undefined,
                        }));
                        updateDraft(
                          {
                            ...draft,
                            batchEligibleSharePercent: e.target.value,
                          },
                          "batchEligibleSharePercent",
                        );
                      }}
                      aria-invalid={Boolean(
                        fieldErrors.batchEligibleSharePercent,
                      )}
                      aria-describedby={
                        fieldErrors.batchEligibleSharePercent
                          ? "batch-eligible-error"
                          : "batch-eligible-hint"
                      }
                      className={cn(
                        "w-16 rounded-md border bg-white px-2 py-1 text-right font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-2 focus:outline-indigo-500/20",
                        fieldErrors.batchEligibleSharePercent
                          ? "border-rose-400"
                          : "border-slate-300",
                      )}
                    />
                    <span className="text-xs text-slate-500">%</span>
                  </div>
                </div>
                <input
                  type="range"
                  aria-label="Batch-Eligible Share slider"
                  min={0}
                  max={100}
                  step={1}
                  value={batchShareClamped}
                  onChange={(e) => {
                    setFieldErrors((prev) => ({
                      ...prev,
                      batchEligibleSharePercent: undefined,
                    }));
                    updateDraft({
                      ...draft,
                      batchEligibleSharePercent: e.target.value,
                    });
                  }}
                  className="h-1.5 w-full cursor-pointer accent-indigo-600"
                />
                {fieldErrors.batchEligibleSharePercent ? (
                  <p
                    id="batch-eligible-error"
                    className="text-[11px] font-medium text-rose-600"
                  >
                    {fieldErrors.batchEligibleSharePercent}
                  </p>
                ) : (
                  <p
                    id="batch-eligible-hint"
                    className="text-[11px] text-slate-500"
                  >
                    Share of requests tolerant of asynchronous batch windows.
                  </p>
                )}
              </div>
            </div>
          </fieldset>

          {/* Form Footer */}
          <div className="space-y-3 border-t border-slate-100 pt-5">
            {confirmingReset ? (
              <div
                role="region"
                aria-label="Confirm workload reset"
                className="flex flex-col justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50/80 px-4 py-3 sm:flex-row sm:items-center"
              >
                <p className="text-xs font-medium text-amber-950">
                  Reset all fields to starter defaults and clear saved browser
                  state?
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleConfirmReset}
                    className="rounded-md bg-amber-700 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-amber-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700"
                  >
                    Confirm Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingReset(false)}
                    className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-600"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : null}

            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={() => setConfirmingReset(true)}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-600 sm:w-auto"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset Defaults</span>
              </button>

              <div className="flex flex-col items-stretch gap-2.5 sm:flex-row sm:items-center sm:gap-3">
                {lastSubmittedNotice ? (
                  <span className="inline-flex items-center justify-center gap-1 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Profile saved</span>
                  </span>
                ) : null}

                <button
                  type="submit"
                  className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 sm:w-auto"
                >
                  <span>Analyze Workload Profile</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
