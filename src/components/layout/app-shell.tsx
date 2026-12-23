"use client";

import { useState, type ReactNode } from "react";
import {
  Activity,
  BarChart3,
  Cpu,
  Database,
  Layers,
  MailCheck,
  Menu,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { StatusPill } from "@/components/ui/status-pill";
import { cn } from "@/lib/utils/cn";
import type { ServerEnvStatus } from "@/lib/env";

interface NavItem {
  id: string;
  label: string;
  href: string;
  icon: ReactNode;
  badge?: string;
}

const NAV_ITEMS: readonly NavItem[] = [
  {
    id: "overview",
    label: "Overview",
    href: "#overview",
    icon: <Activity className="h-4 w-4" aria-hidden="true" />,
  },
  {
    id: "workload",
    label: "Workload Input",
    href: "#workload-intake",
    icon: <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />,
  },
  {
    id: "summary",
    label: "Live Cost Summary",
    href: "#workload-summary",
    icon: <BarChart3 className="h-4 w-4" aria-hidden="true" />,
  },
  {
    id: "optimization",
    label: "Optimization Levers",
    href: "#optimization-breakdown",
    icon: <Activity className="h-4 w-4" aria-hidden="true" />,
  },
  {
    id: "saved",
    label: "Saved Profiles",
    href: "#saved-workloads",
    icon: <Database className="h-4 w-4" aria-hidden="true" />,
  },
  {
    id: "catalog",
    label: "Provider Catalog",
    href: "#model-catalog",
    icon: <Layers className="h-4 w-4" aria-hidden="true" />,
  },
  {
    id: "lead",
    label: "Request Review",
    href: "#lead-capture",
    icon: <MailCheck className="h-4 w-4" aria-hidden="true" />,
  },
];

interface AppShellProps {
  envStatus: ServerEnvStatus;
  catalogModelCount: number;
  verifiedModelCount: number;
  children: ReactNode;
}

export function AppShell({
  envStatus,
  catalogModelCount,
  verifiedModelCount,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeNavId, setActiveNavId] = useState("workload");

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between gap-6 p-4">
      <div className="space-y-6">
        <div className="flex items-center gap-2.5 px-2 pt-1">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs">
            <Cpu className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold tracking-tight text-slate-900">
              LLM Cost Optimizer
            </p>
            <p className="text-[11px] text-slate-500">
              Workload &amp; Spend Planning
            </p>
          </div>
        </div>

        <nav aria-label="Primary navigation" className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const isActive = activeNavId === item.id;
            return (
              <a
                key={item.id}
                href={item.href}
                onClick={() => {
                  setActiveNavId(item.id);
                  setMobileMenuOpen(false);
                }}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600",
                  isActive
                    ? "bg-indigo-50 text-indigo-700"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                )}
              >
                <span className="flex items-center gap-2.5">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {item.badge ? (
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                    {item.badge}
                  </span>
                ) : null}
              </a>
            );
          })}
        </nav>
      </div>

      <div className="space-y-2 border-t border-slate-200/80 pt-4 pb-8">
        <div className="flex items-center gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          <Database className="h-3.5 w-3.5" aria-hidden="true" />
          <span>System Status</span>
        </div>
        <StatusPill label="Workload Intake" active activeText="Active" />
        <StatusPill label="Neon Postgres" active={envStatus.databaseConfigured} />
        <StatusPill label="Resend Email" active={envStatus.resendConfigured} />
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-indigo-600 focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-white"
      >
        Skip to main content
      </a>

      <div className="flex min-h-screen">
        <aside className="hidden w-64 shrink-0 border-r border-slate-200/90 bg-white lg:block">
          <div className="sticky top-0 h-screen overflow-y-auto">
            {sidebarContent}
          </div>
        </aside>

        {mobileMenuOpen ? (
          <div
            className="fixed inset-0 z-40 flex lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
          >
            <div
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-white shadow-xl">
              <div className="flex items-center justify-end border-b border-slate-100 px-4 py-3">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-indigo-600"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">{sidebarContent}</div>
            </div>
          </div>
        ) : null}

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/90 backdrop-blur-md">
            <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  aria-label="Open navigation menu"
                  className="shrink-0 rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-indigo-600 lg:hidden"
                >
                  <Menu className="h-4 w-4" aria-hidden="true" />
                </button>
                <div className="flex min-w-0 items-center gap-2 text-xs">
                  <span className="truncate font-semibold text-slate-900">
                    LLM Cost Optimizer
                  </span>
                  <span className="hidden text-slate-300 sm:inline" aria-hidden="true">
                    /
                  </span>
                  <span className="hidden text-slate-500 sm:inline">
                    Workload Dashboard
                  </span>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <span className="hidden sm:inline-flex">
                  <Badge variant="accent">Live Cost Optimizer</Badge>
                </span>
                <span className="inline-flex sm:hidden">
                  <Badge variant="neutral">{catalogModelCount} Models</Badge>
                </span>
                <span className="hidden sm:inline-flex">
                  <Badge variant="neutral">
                    {catalogModelCount} Catalog Models
                  </Badge>
                </span>
                <span className="hidden md:inline-flex">
                  <Badge
                    variant={verifiedModelCount > 0 ? "success" : "neutral"}
                  >
                    {verifiedModelCount} Verified Prices
                  </Badge>
                </span>
              </div>
            </div>
          </header>

          <main
            id="main-content"
            className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8"
          >
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
