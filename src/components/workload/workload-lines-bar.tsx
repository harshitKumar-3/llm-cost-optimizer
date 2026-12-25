"use client";

import { Layers, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  MAX_WORKLOAD_LINES,
  type EvaluatedWorkloadLine,
} from "@/lib/cost-engine/portfolio";
import { getModelById } from "@/lib/models/pricing-registry";
import { cn } from "@/lib/utils/cn";
import { formatCompactNumber, formatCurrencyUsd } from "@/lib/utils/format";

interface WorkloadLinesBarProps {
  lines: EvaluatedWorkloadLine[];
  selectedLineId: string;
  onSelectLine: (lineId: string) => void;
  onAddLine: () => void;
  onRemoveLine: (lineId: string) => void;
}

export function WorkloadLinesBar({
  lines,
  selectedLineId,
  onSelectLine,
  onAddLine,
  onRemoveLine,
}: WorkloadLinesBarProps) {
  const canAdd = lines.length < MAX_WORKLOAD_LINES;
  const canRemove = lines.length > 1;

  return (
    <section
      aria-label="Workload lines manager"
      className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-indigo-600" aria-hidden="true" />
          <h2 className="text-xs font-semibold text-slate-900">
            Workload Lines
          </h2>
          <Badge variant="neutral">{lines.length} active</Badge>
        </div>

        <button
          type="button"
          onClick={onAddLine}
          disabled={!canAdd}
          className="inline-flex h-7 items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2.5 text-[11px] font-semibold text-indigo-700 transition-colors hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Add Workload Line</span>
        </button>
      </div>

      <p className="mt-1 text-[11px] text-slate-500">
        Model one workload or add multiple independent workload lines to aggregate
        total monthly spend and savings.
      </p>

      <div className="mt-3 space-y-2">
        {lines.map((line) => {
          const isSelected = line.id === selectedLineId;
          const model = getModelById(line.workload.currentModelId);
          const spendLabel =
            line.analysis.status === "calculated" &&
            line.analysis.currentMonthlySpendUsd !== null
              ? formatCurrencyUsd(line.analysis.currentMonthlySpendUsd)
              : "Unavailable";

          return (
            <div
              key={line.id}
              className={cn(
                "flex items-center justify-between gap-2 rounded-lg border px-3 py-2 transition-colors",
                isSelected
                  ? "border-indigo-500 bg-indigo-50/50"
                  : "border-slate-200 bg-slate-50/50 hover:border-slate-300",
              )}
            >
              <button
                type="button"
                onClick={() => onSelectLine(line.id)}
                className="min-w-0 flex-1 text-left focus-visible:outline-2 focus-visible:outline-indigo-600"
              >
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span
                    className={cn(
                      "text-xs font-semibold",
                      isSelected ? "text-indigo-800" : "text-slate-900",
                    )}
                  >
                    {line.label}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {model?.displayName ?? line.workload.currentModelId} ·{" "}
                    {formatCompactNumber(line.workload.monthlyRequests)} req/mo
                  </span>
                </div>
              </button>

              <div className="flex shrink-0 items-center gap-2">
                <span className="font-mono text-[11px] font-medium text-slate-700">
                  {spendLabel}
                </span>
                {canRemove ? (
                  <button
                    type="button"
                    onClick={() => onRemoveLine(line.id)}
                    aria-label={`Remove ${line.label}`}
                    title={`Remove ${line.label}`}
                    className="inline-flex h-6 w-6 items-center justify-center rounded border border-slate-200 bg-white text-slate-500 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
