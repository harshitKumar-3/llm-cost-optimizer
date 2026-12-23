"use client";

import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, ShieldAlert } from "lucide-react";
import {
  buildLeverSavingsChartData,
  buildSpendComparisonChartData,
} from "@/lib/cost-engine";
import { formatCompactNumber, formatCurrencyUsd } from "@/lib/utils/format";
import type { CostOptimizationAnalysis } from "@/types";

interface CostChartsProps {
  analysis: CostOptimizationAnalysis;
}

interface TooltipPayloadItem {
  name?: string;
  value?: number;
  payload?: {
    name?: string;
    isAssumption?: boolean;
  };
}

interface CurrencyTooltipProps {
  active?: boolean;
  payload?: readonly TooltipPayloadItem[];
  label?: string;
}

function CurrencyTooltip({ active, payload, label }: CurrencyTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const first = payload[0];
  if (!first || typeof first.value !== "number") {
    return null;
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
      <p className="font-semibold text-slate-900">
        {label ?? first.payload?.name}
      </p>
      <p className="mt-0.5 font-mono text-indigo-700">
        {formatCurrencyUsd(first.value)} / mo
      </p>
      {first.payload?.isAssumption ? (
        <p className="mt-1 text-[10px] text-amber-700">
          *Assignment assumption (20%), not an official provider discount
        </p>
      ) : null}
    </div>
  );
}

function formatAxisUsd(value: number): string {
  if (value === 0) {
    return "$0";
  }
  if (Math.abs(value) >= 1000) {
    return `$${formatCompactNumber(value)}`;
  }
  if (Math.abs(value) >= 10) {
    return `$${Math.round(value)}`;
  }
  return `$${value.toFixed(2)}`;
}

const SHORT_SPEND_AXIS_LABELS: Record<string, string> = {
  "Current Spend": "Current",
  "Optimized Spend": "Optimized",
};

function formatSpendAxisTick(value: string): string {
  return SHORT_SPEND_AXIS_LABELS[value] ?? value;
}

const SHORT_LEVER_AXIS_LABELS: Record<string, string> = {
  "Model Downgrade": "Downgrade",
  "Prompt Caching": "Caching",
  "Batch API": "Batch",
  "Committed (20%*)": "Committed*",
};

function formatLeverAxisTick(value: string): string {
  return SHORT_LEVER_AXIS_LABELS[value] ?? value;
}

export function CostCharts({ analysis }: CostChartsProps) {
  const spendData = useMemo(
    () => buildSpendComparisonChartData(analysis),
    [analysis],
  );
  const leverData = useMemo(
    () => buildLeverSavingsChartData(analysis),
    [analysis],
  );

  if (analysis.status !== "calculated" || !spendData || !leverData) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center">
        <div className="mx-auto mb-2.5 flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-400">
          <ShieldAlert className="h-5 w-5" aria-hidden="true" />
        </div>
        <p className="text-xs font-semibold text-slate-800">
          Cost Charts Unavailable
        </p>
        <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
          Verified baseline pricing is unavailable for the selected model, so
          baseline spend and lever savings charts cannot be plotted without
          inventing rates.
        </p>
      </div>
    );
  }

  const totalLeverSavings = leverData.reduce(
    (sum, item) => sum + item.savingsUsd,
    0,
  );

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {/* Chart 1: Monthly Baseline vs Optimized Cost */}
      <div className="rounded-xl border border-slate-200/90 bg-white p-4">
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold text-slate-900">
              Monthly Baseline vs. Optimized Spend
            </h3>
            <p className="text-[11px] text-slate-500">
              USD per month across verified pricing &amp; active levers
            </p>
          </div>
          <span className="font-mono text-[11px] font-medium text-slate-500">
            USD/mo
          </span>
        </div>

        <div
          role="img"
          className="h-56 w-full"
          aria-label="Monthly baseline vs optimized spend chart"
        >
          <ResponsiveContainer
            width="100%"
            height="100%"
            initialDimension={{ width: 340, height: 224 }}
          >
            <BarChart
              data={spendData}
              margin={{ top: 10, right: 12, left: 4, bottom: 8 }}
              barCategoryGap="28%"
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="#e2e8f0"
              />
              <XAxis
                dataKey="name"
                tickFormatter={formatSpendAxisTick}
                tick={{ fontSize: 11, fill: "#475569" }}
                axisLine={{ stroke: "#cbd5e1" }}
                tickLine={false}
                interval={0}
                padding={{ left: 16, right: 16 }}
              />
              <YAxis
                tickFormatter={formatAxisUsd}
                tick={{ fontSize: 11, fill: "#64748b" }}
                axisLine={false}
                tickLine={false}
                width={54}
              />
              <Tooltip
                content={<CurrencyTooltip />}
                cursor={{ fill: "rgba(241, 245, 249, 0.7)" }}
              />
              <Bar dataKey="amountUsd" radius={[6, 6, 0, 0]} maxBarSize={68}>
                {spendData.map((entry) => (
                  <Cell key={entry.name} fill={entry.fill} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Chart 2: Savings Contribution by Optimization Lever */}
      <div className="rounded-xl border border-slate-200/90 bg-white p-4">
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold text-slate-900">
              Monthly Savings by Optimization Lever
            </h3>
            <p className="text-[11px] text-slate-500">
              Mutually exclusive breakdown (*20% committed is an assumption)
            </p>
          </div>
          <span className="font-mono text-[11px] font-medium text-slate-500">
            USD/mo
          </span>
        </div>

        {totalLeverSavings <= 0 ? (
          <div className="flex h-56 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-4 text-center">
            <BarChart3
              className="mb-2 h-5 w-5 text-slate-400"
              aria-hidden="true"
            />
            <p className="text-xs font-medium text-slate-700">
              $0.00 optimization savings
            </p>
            <p className="mt-1 max-w-xs text-[11px] text-slate-500">
              No lever produced monthly savings for the current inputs and
              verified pricing rules.
            </p>
          </div>
        ) : (
          <div
            role="img"
            className="h-56 w-full"
            aria-label="Monthly savings contribution by optimization lever chart"
          >
            <ResponsiveContainer
              width="100%"
              height="100%"
              initialDimension={{ width: 340, height: 224 }}
            >
              <BarChart
                layout="vertical"
                data={leverData}
                margin={{ top: 8, right: 16, left: 4, bottom: 4 }}
                barCategoryGap="22%"
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  horizontal={false}
                  stroke="#e2e8f0"
                />
                <XAxis
                  type="number"
                  tickFormatter={formatAxisUsd}
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={{ stroke: "#cbd5e1" }}
                  tickLine={false}
                  tickCount={4}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  tickFormatter={formatLeverAxisTick}
                  tick={{ fontSize: 11, fill: "#475569" }}
                  axisLine={false}
                  tickLine={false}
                  width={76}
                  interval={0}
                />
                <Tooltip
                  content={<CurrencyTooltip />}
                  cursor={{ fill: "rgba(241, 245, 249, 0.7)" }}
                />
                <Bar dataKey="savingsUsd" radius={[0, 6, 6, 0]} maxBarSize={26}>
                  {leverData.map((entry) => (
                    <Cell key={entry.key} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}
