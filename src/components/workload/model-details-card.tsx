import { ExternalLink, Info } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  formatAvailabilityStatusLabel,
  formatModelTierLabel,
  getModelById,
  getProviderById,
} from "@/lib/models/pricing-registry";
import { formatInteger } from "@/lib/utils/format";
import type { ProviderId } from "@/types";

interface ModelDetailsCardProps {
  providerId: ProviderId;
  modelId: string;
}

function formatRateUsd(amount: number): string {
  return `$${amount.toString()}`;
}

export function ModelDetailsCard({
  providerId,
  modelId,
}: ModelDetailsCardProps) {
  const provider = getProviderById(providerId);
  const model = getModelById(modelId);

  if (!provider || !model || model.provider !== providerId) {
    return (
      <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900">
        Select a valid provider and model to view verified model metadata.
      </div>
    );
  }

  const tierLabel = formatModelTierLabel(model.tier);
  const availabilityLabel = formatAvailabilityStatusLabel(
    model.availabilityStatus,
  );

  return (
    <div className="rounded-lg border border-slate-200/90 bg-slate-50/70 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-900">
              {model.displayName}
            </span>
            <Badge variant="accent">{tierLabel}</Badge>
            <Badge
              variant={
                model.availabilityStatus === "active" ? "success" : "warning"
              }
            >
              {availabilityLabel}
            </Badge>
          </div>
          <p className="font-mono text-[11px] text-slate-500">{model.id}</p>
        </div>

        <a
          href={model.pricing.pricingSourceUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-slate-300 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        >
          <span>Pricing Source</span>
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>
      </div>

      <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
        {model.summary}
      </p>

      {model.lifecycleNote ? (
        <div
          className={
            model.availabilityStatus === "deprecated" ||
            model.availabilityStatus === "unavailable"
              ? "mt-2.5 rounded-md border border-amber-200 bg-amber-50/80 px-2.5 py-2 text-[11px] text-amber-950"
              : "mt-2.5 rounded-md border border-slate-200/80 bg-white px-2.5 py-2 text-[11px] text-slate-600"
          }
        >
          {model.lifecycleNote}
        </div>
      ) : null}

      <dl className="mt-3 grid grid-cols-1 gap-2.5 border-t border-slate-200/70 pt-3 sm:grid-cols-3">
        <div>
          <dt className="text-[11px] text-slate-500">Provider Tier</dt>
          <dd className="text-xs font-medium text-slate-800">
            {model.providerTierLabel}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] text-slate-500">Context Window</dt>
          <dd className="font-mono text-xs font-medium text-slate-800">
            {model.contextWindowTokens !== null
              ? `${formatInteger(model.contextWindowTokens)} tokens`
              : "Unavailable"}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] text-slate-500">
            Rate Card ({model.pricing.verifiedAt})
          </dt>
          {model.pricing.status === "verified" ? (
            <dd className="font-mono text-xs font-medium text-slate-800">
              {formatRateUsd(model.pricing.inputPerMillionUsd)} in /{" "}
              {formatRateUsd(model.pricing.outputPerMillionUsd)} out per 1M
            </dd>
          ) : (
            <dd className="flex items-center gap-1 text-xs font-medium text-slate-600">
              <Info
                className="h-3.5 w-3.5 shrink-0 text-slate-400"
                aria-hidden="true"
              />
              <span>Unavailable</span>
            </dd>
          )}
        </div>
      </dl>

      {model.pricing.status === "verified" ? (
        <div className="mt-2.5 space-y-1.5 border-t border-slate-200/60 pt-2.5 text-[11px] text-slate-500">
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <span>
              Cached read:{" "}
              <strong className="font-mono font-medium text-slate-700">
                {model.pricing.cachedInputPerMillionUsd !== null
                  ? `${formatRateUsd(model.pricing.cachedInputPerMillionUsd)} / 1M`
                  : "Unavailable"}
              </strong>
            </span>
            {model.pricing.cacheWrite5mPerMillionUsd != null ? (
              <span>
                Cache write (5m / 1h):{" "}
                <strong className="font-mono font-medium text-slate-700">
                  {formatRateUsd(model.pricing.cacheWrite5mPerMillionUsd)} /{" "}
                  {model.pricing.cacheWrite1hPerMillionUsd != null
                    ? formatRateUsd(model.pricing.cacheWrite1hPerMillionUsd)
                    : "—"}{" "}
                  per 1M
                </strong>
              </span>
            ) : null}
            <span>
              Batch API:{" "}
              <strong className="font-mono font-medium text-slate-700">
                {model.pricing.batchSupported &&
                model.pricing.batchDiscountPercent !== null
                  ? `${model.pricing.batchDiscountPercent}% off`
                  : "Not offered / Unavailable"}
              </strong>
            </span>
          </div>
          {model.pricing.pricingNotes ? (
            <p className="leading-relaxed text-slate-500">
              {model.pricing.pricingNotes}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="mt-2.5 border-t border-slate-200/60 pt-2.5 text-[11px] text-slate-500">
          {model.pricing.note}
        </p>
      )}
    </div>
  );
}
