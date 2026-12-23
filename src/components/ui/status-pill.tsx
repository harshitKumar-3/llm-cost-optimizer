import { cn } from "@/lib/utils/cn";

interface StatusPillProps {
  label: string;
  active: boolean;
  activeText?: string;
  inactiveText?: string;
}

export function StatusPill({
  label,
  active,
  activeText = "Configured",
  inactiveText = "Pending setup",
}: StatusPillProps) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2">
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className={cn(
            "h-2 w-2 rounded-full",
            active ? "bg-emerald-500" : "bg-slate-300",
          )}
        />
        <span className="text-xs font-medium text-slate-700">{label}</span>
      </div>
      <span
        className={cn(
          "text-[11px] font-medium",
          active ? "text-emerald-700" : "text-slate-500",
        )}
      >
        {active ? activeText : inactiveText}
      </span>
    </div>
  );
}
