"use client";

import { useEffect, useMemo, useState } from "react";
import { CostComparisonPanel } from "@/components/analytics/cost-comparison-panel";
import { OptimizationBreakdown } from "@/components/analytics/optimization-breakdown";
import { NaturalLanguageIntake } from "@/components/workload/natural-language-intake";
import { SavedWorkloadsPanel } from "@/components/workload/saved-workloads-panel";
import { WorkloadIntakePanel } from "@/components/workload/workload-intake-panel";
import { WorkloadLinesBar } from "@/components/workload/workload-lines-bar";
import { DEFAULT_WORKLOAD_INPUT } from "@/lib/ai/intake-schema";
import {
  MAX_WORKLOAD_LINES,
  optimizeWorkloadPortfolio,
  type WorkloadLine,
} from "@/lib/cost-engine/portfolio";
import { parseSharedWorkloadFromSearch } from "@/lib/storage/share-url";
import {
  clearStoredWorkloads,
  loadStoredWorkload,
  loadStoredWorkloadLines,
  saveStoredWorkload,
  saveStoredWorkloadLines,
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
  const [workloadLines, setWorkloadLines] = useState<WorkloadLine[]>(() => [
    {
      id: "line-1",
      label: "Workload 1",
      workload: initialWorkload,
    },
  ]);
  const [selectedLineId, setSelectedLineId] = useState("line-1");
  const [formSeed, setFormSeed] = useState<WorkloadInput>(initialWorkload);
  const [formRevision, setFormRevision] = useState(0);
  const [restored, setRestored] = useState(restoredFromStorage);
  const [sharedNotice, setSharedNotice] = useState<string | null>(null);
  const [sharedWarning, setSharedWarning] = useState<string | null>(null);
  const [hasDraftValidationIssues, setHasDraftValidationIssues] =
    useState(false);

  const selectedLine =
    workloadLines.find((line) => line.id === selectedLineId) ??
    workloadLines[0]!;
  const activeWorkload = selectedLine.workload;

  useEffect(() => {
    const sharedResult =
      typeof window !== "undefined"
        ? parseSharedWorkloadFromSearch(window.location.search)
        : { status: "none" as const };

    if (sharedResult.status === "ok") {
      const frame = requestAnimationFrame(() => {
        const sharedLines: WorkloadLine[] = [
          {
            id: "line-1",
            label: "Shared Workload",
            workload: sharedResult.workload,
          },
        ];
        setWorkloadLines(sharedLines);
        setSelectedLineId("line-1");
        setFormSeed(sharedResult.workload);
        setFormRevision((prev) => prev + 1);
        setSharedNotice(
          "Loaded shared workload parameters from URL (non-PII configuration only).",
        );
        setSharedWarning(null);
      });
      return () => cancelAnimationFrame(frame);
    }

    const storedLines = loadStoredWorkloadLines();
    const storedDraft = loadStoredWorkload(WORKLOAD_DRAFT_STORAGE_KEY);
    const storedSubmitted = loadStoredWorkload(WORKLOAD_SUBMITTED_STORAGE_KEY);
    const restoredWorkload = storedDraft ?? storedSubmitted;

    if (!storedLines && !restoredWorkload && sharedResult.status !== "invalid") {
      return;
    }

    const frame = requestAnimationFrame(() => {
      if (sharedResult.status === "invalid") {
        setSharedWarning(sharedResult.reason);
      }
      if (storedLines && storedLines.length > 0) {
        setWorkloadLines(storedLines);
        setSelectedLineId(storedLines[0]!.id);
        setFormSeed(storedLines[0]!.workload);
        setFormRevision((prev) => prev + 1);
        setRestored(true);
      } else if (restoredWorkload) {
        const nextLines: WorkloadLine[] = [
          {
            id: "line-1",
            label: "Workload 1",
            workload: restoredWorkload,
          },
        ];
        setWorkloadLines(nextLines);
        setSelectedLineId("line-1");
        setFormSeed(restoredWorkload);
        setFormRevision((prev) => prev + 1);
        setRestored(true);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  const portfolio = useMemo(
    () => optimizeWorkloadPortfolio(workloadLines),
    [workloadLines],
  );
  const selectedEvaluated =
    portfolio.lines.find((item) => item.id === selectedLine.id) ??
    portfolio.lines[0]!;
  const analysis = selectedEvaluated.analysis;

  function updateSelectedLineWorkload(nextWorkload: WorkloadInput) {
    setWorkloadLines((prev) => {
      const updated = prev.map((line) =>
        line.id === selectedLine.id
          ? { ...line, workload: nextWorkload }
          : line,
      );
      saveStoredWorkloadLines(updated);
      return updated;
    });
  }

  function handleDraftChange(validDraft: WorkloadInput) {
    setHasDraftValidationIssues(false);
    updateSelectedLineWorkload(validDraft);
    saveStoredWorkload(WORKLOAD_DRAFT_STORAGE_KEY, validDraft);
  }

  function handleInvalidDraft() {
    setHasDraftValidationIssues(true);
  }

  function handleSubmitWorkload(validated: WorkloadInput) {
    setHasDraftValidationIssues(false);
    updateSelectedLineWorkload(validated);
    saveStoredWorkload(WORKLOAD_DRAFT_STORAGE_KEY, validated);
    saveStoredWorkload(WORKLOAD_SUBMITTED_STORAGE_KEY, validated);
  }

  function handleApplyExtraction(validated: WorkloadInput) {
    setHasDraftValidationIssues(false);
    setFormSeed(validated);
    setFormRevision((prev) => prev + 1);
    updateSelectedLineWorkload(validated);
    saveStoredWorkload(WORKLOAD_DRAFT_STORAGE_KEY, validated);
    saveStoredWorkload(WORKLOAD_SUBMITTED_STORAGE_KEY, validated);
  }

  function handleSelectLine(lineId: string) {
    const target = workloadLines.find((line) => line.id === lineId);
    if (!target) {
      return;
    }
    setHasDraftValidationIssues(false);
    setSelectedLineId(target.id);
    setFormSeed(target.workload);
    setFormRevision((prev) => prev + 1);
  }

  function handleAddLine() {
    if (workloadLines.length >= MAX_WORKLOAD_LINES) {
      return;
    }
    const nextIndex = workloadLines.length + 1;
    const newId = `line-${Date.now()}-${nextIndex}`;
    const newLine: WorkloadLine = {
      id: newId,
      label: `Workload ${nextIndex}`,
      workload: { ...DEFAULT_WORKLOAD_INPUT },
    };
    const updated = [...workloadLines, newLine];
    setWorkloadLines(updated);
    saveStoredWorkloadLines(updated);
    setHasDraftValidationIssues(false);
    setSelectedLineId(newId);
    setFormSeed(newLine.workload);
    setFormRevision((prev) => prev + 1);
  }

  function handleRemoveLine(lineId: string) {
    if (workloadLines.length <= 1) {
      return;
    }
    const filtered = workloadLines.filter((line) => line.id !== lineId);
    setWorkloadLines(filtered);
    saveStoredWorkloadLines(filtered);
    if (selectedLineId === lineId) {
      const nextActive = filtered[0]!;
      setSelectedLineId(nextActive.id);
      setFormSeed(nextActive.workload);
      setFormRevision((prev) => prev + 1);
    }
    setHasDraftValidationIssues(false);
  }

  function handleResetConfirm() {
    clearStoredWorkloads();
    const resetLines: WorkloadLine[] = [
      {
        id: "line-1",
        label: "Workload 1",
        workload: DEFAULT_WORKLOAD_INPUT,
      },
    ];
    setHasDraftValidationIssues(false);
    setRestored(false);
    setWorkloadLines(resetLines);
    setSelectedLineId("line-1");
    setFormSeed(DEFAULT_WORKLOAD_INPUT);
    setFormRevision((prev) => prev + 1);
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

          <WorkloadLinesBar
            lines={portfolio.lines}
            selectedLineId={selectedLine.id}
            onSelectLine={handleSelectLine}
            onAddLine={handleAddLine}
            onRemoveLine={handleRemoveLine}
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
            portfolio={portfolio}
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
