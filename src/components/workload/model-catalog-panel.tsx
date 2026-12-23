import { ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  formatAvailabilityStatusLabel,
  formatModelTierLabel,
  getModelsByProvider,
  getProviders,
} from "@/lib/models/pricing-registry";

export function ModelCatalogPanel() {
  const providers = getProviders();

  return (
    <section id="model-catalog" aria-label="Supported providers and model tiers">
      <Card>
        <CardHeader>
          <CardTitle>Supported Providers &amp; Audited Model Tiers</CardTitle>
          <CardDescription>
            Six provider categories audited against official documentation.
            Verified rates are shown per 1M USD tokens; unverified entries remain
            explicitly unavailable.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {providers.map((provider) => {
              const models = getModelsByProvider(provider.id);
              return (
                <div
                  key={provider.id}
                  className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200/90 bg-slate-50/50 p-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-semibold text-slate-900">
                          {provider.name}
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          {provider.categoryLabel}
                        </p>
                      </div>
                      <a
                        href={provider.pricingUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:text-indigo-700"
                      >
                        <span>Pricing</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </div>

                    <ul className="space-y-1.5">
                      {models.map((model) => (
                        <li
                          key={model.id}
                          className="space-y-1 rounded-md border border-slate-200/80 bg-white px-2.5 py-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium text-slate-800">
                                {model.displayName}
                              </p>
                              <p className="truncate font-mono text-[10px] text-slate-500">
                                {model.id}
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              {model.availabilityStatus !== "active" ? (
                                <Badge
                                  variant={
                                    model.availabilityStatus === "deprecated" ||
                                    model.availabilityStatus === "unavailable"
                                      ? "warning"
                                      : "neutral"
                                  }
                                >
                                  {formatAvailabilityStatusLabel(
                                    model.availabilityStatus,
                                  )}
                                </Badge>
                              ) : null}
                              <Badge variant="neutral">
                                {formatModelTierLabel(model.tier)}
                              </Badge>
                            </div>
                          </div>
                          <p className="font-mono text-[10px] text-slate-600">
                            {model.pricing.status === "verified"
                              ? `$${model.pricing.inputPerMillionUsd} in / $${model.pricing.outputPerMillionUsd} out per 1M`
                              : "Pricing: Unavailable"}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <a
                    href={provider.docsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-800"
                  >
                    <span>Official model docs</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
