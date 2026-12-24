"use client";

import { useEffect, useMemo, useState } from "react";
import { CostComparisonPanel } from "@/components/analytics/cost-comparison-panel";
import { OptimizationBreakdown } from "@/components/analytics/optimization-breakdown";
import { NaturalLanguageIntake } from "@/components/workload/natural-language-intake";
import { SavedWorkloadsPanel } from "@/components/workload/saved-workloads-panel";
import { WorkloadIntakePanel } from "@/components/workload/workload-intake-panel";
import { DEFAULT_WORKLOAD_INPUT } from "@/lib/ai/intake-schema";
import { optimizeWorkloadCost } from "@/lib/cost-engine";
import { parseSharedWorkloadFromSearch } from "@/lib/storage/share-url";
import {
  clearStoredWorkloads,
  loadStoredWorkload,
  saveStoredWorkload,
  WORKLOAD_DRAFT_STORAGE_KEY,
  WORKLOAD_SUBMITTED_STORAGE_KEY,
} from "@/lib/storage/workload-storage";
import type { WorkloadInput } from "@/types";

interface WorkloadWorkspaceProps {
  aiIntakeConfigured: boolean;
  databaseConfigured?: boolean;
}

export function WorkloadWorkspace({
  aiIntakeConfigured,
  databaseConfigured = false,
}: WorkloadWorkspaceProps) {
  return (
    <WorkloadWorkspaceInner
      initialWorkload={DEFAULT_WORKLOAD_INPUT}
      restoredFromStorage={false}
      aiIntakeConfigured={aiIntakeConfigured}
      databaseConfigured={databaseConfigured}
    />
  );
}

interface WorkloadWorkspaceInnerProps {
  initialWorkload: WorkloadInput;
  restoredFromStorage: boolean;
  aiIntakeConfigured: boolean;
  databaseConfigured: boolean;
}

function WorkloadWorkspaceInner({
  initialWorkload,
  restoredFromStorage,
  aiIntakeConfigured,
  databaseConfigured,
}: WorkloadWorkspaceInnerProps) {
  const [formSeed, setFormSeed] = useState<WorkloadInput>(initialWorkload);
  const [formRevision, setFormRevision] = useState(0);
  const [activeWorkload, setActiveWorkload] =
    useState<WorkloadInput>(initialWorkload);
  const [restored, setRestored] = useState(restoredFromStorage);
  const [sharedNotice, setSharedNotice] = useState<string | null>(null);
  const [sharedWarning, setSharedWarning] = useState<string | null>(null);
  const [hasDraftValidationIssues, setHasDraftValidationIssues] =
    useState(false);

  useEffect(() => {
    const sharedResult =
      typeof window !== "undefined"
        ? parseSharedWorkloadFromSearch(window.location.search)
        : { status: "none" as const };

    if (sharedResult.status === "ok") {
      const frame = requestAnimationFrame(() => {
        setFormSeed(sharedResult.workload);
        setFormRevision((prev) => prev + 1);
        setActiveWorkload(sharedResult.workload);
        setSharedNotice(
          "Loaded shared workload parameters from URL (non-PII configuration only).",
        );
        setSharedWarning(null);
      });
      return () => cancelAnimationFrame(frame);
    }

    const storedDraft = loadStoredWorkload(WORKLOAD_DRAFT_STORAGE_KEY);
    const storedSubmitted = loadStoredWorkload(WORKLOAD_SUBMITTED_STORAGE_KEY);
    const restoredWorkload = storedDraft ?? storedSubmitted;
    if (!restoredWorkload && sharedResult.status !== "invalid") {
      return;
    }

    const frame = requestAnimationFrame(() => {
      if (sharedResult.status === "invalid") {
        setSharedWarning(sharedResult.reason);
      }
      if (restoredWorkload) {
        setFormSeed(restoredWorkload);
        setFormRevision((prev) => prev + 1);
        setActiveWorkload(restoredWorkload);
        setRestored(true);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  const analysis = useMemo(
    () => optimizeWorkloadCost(activeWorkload),
    [activeWorkload],
  );

  function handleDraftChange(validDraft: WorkloadInput) {
    setHasDraftValidationIssues(false);
    setActiveWorkload(validDraft);
    saveStoredWorkload(WORKLOAD_DRAFT_STORAGE_KEY, validDraft);
  }

  function handleInvalidDraft() {
    setHasDraftValidationIssues(true);
  }

  function handleSubmitWorkload(validated: WorkloadInput) {
    setHasDraftValidationIssues(false);
    setActiveWorkload(validated);
    saveStoredWorkload(WORKLOAD_DRAFT_STORAGE_KEY, validated);
    saveStoredWorkload(WORKLOAD_SUBMITTED_STORAGE_KEY, validated);
  }

  function handleApplyExtraction(validated: WorkloadInput) {
    setHasDraftValidationIssues(false);
    setFormSeed(validated);
    setFormRevision((prev) => prev + 1);
    setActiveWorkload(validated);
    saveStoredWorkload(WORKLOAD_DRAFT_STORAGE_KEY, validated);
    saveStoredWorkload(WORKLOAD_SUBMITTED_STORAGE_KEY, validated);
  }

  function handleResetConfirm() {
    clearStoredWorkloads();
    setHasDraftValidationIssues(false);
    setFormSeed(DEFAULT_WORKLOAD_INPUT);
    setFormRevision((prev) => prev + 1);
    setActiveWorkload(DEFAULT_WORKLOAD_INPUT);
    setRestored(false);
  }

  return (
    <div className="space-y-6">
      <section
        aria-label="Workload configuration and live cost summary"
        className="grid grid-cols-1 gap-6 xl:grid-cols-12"
      >
        <div className="min-w-0 space-y-6 xl:col-span-5">
          <NaturalLanguageIntake
            aiIntakeConfigured={aiIntakeConfigured}
            onApplyExtraction={handleApplyExtraction}
          />

          <WorkloadIntakePanel
            key={`form-${formRevision}`}
            initialValues={formSeed}
            restoredFromStorage={restored}
            onDraftChange={handleDraftChange}
            onInvalidDraft={handleInvalidDraft}
            onSubmitWorkload={handleSubmitWorkload}
            onResetConfirm={handleResetConfirm}
          />
        </div>
        <div className="min-w-0 space-y-6 xl:col-span-7">
          {sharedNotice ? (
            <div
              role="status"
              className="rounded-lg border border-indigo-200 bg-indigo-50/80 px-4 py-2.5 text-xs text-indigo-950"
            >
              {sharedNotice}
            </div>
          ) : null}
          {sharedWarning ? (
            <div
              role="alert"
              className="rounded-lg border border-amber-200 bg-amber-50/80 px-4 py-2.5 text-xs text-amber-950"
            >
              {sharedWarning}
            </div>
          ) : null}
          <CostComparisonPanel
            analysis={analysis}
            hasDraftValidationIssues={hasDraftValidationIssues}
            activeWorkload={activeWorkload}
          />
          <SavedWorkloadsPanel
            databaseConfigured={databaseConfigured}
            activeWorkload={activeWorkload}
            hasDraftValidationIssues={hasDraftValidationIssues}
            onLoadProfile={handleApplyExtraction}
          />
        </div>
      </section>

      <OptimizationBreakdown analysis={analysis} />
    </div>
  );
}
