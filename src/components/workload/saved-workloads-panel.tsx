"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  BookmarkPlus,
  CheckCircle2,
  Database,
  FolderOpen,
  Loader2,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { MAX_PROFILE_NAME_LENGTH } from "@/lib/db/validation";
import { getModelById, getProviderById } from "@/lib/models/pricing-registry";
import { formatCompactNumber, formatCurrencyUsd } from "@/lib/utils/format";
import type { SavedWorkloadProfile, WorkloadInput } from "@/types";

interface SavedWorkloadsPanelProps {
  databaseConfigured: boolean;
  activeWorkload: WorkloadInput;
  hasDraftValidationIssues: boolean;
  onLoadProfile: (workload: WorkloadInput) => void;
}

export function SavedWorkloadsPanel({
  databaseConfigured,
  activeWorkload,
  hasDraftValidationIssues,
  onLoadProfile,
}: SavedWorkloadsPanelProps) {
  const [profiles, setProfiles] = useState<SavedWorkloadProfile[]>([]);
  const [profileName, setProfileName] = useState("");
  const [loadingList, setLoadingList] = useState(databaseConfigured);
  const [saving, setSaving] = useState(false);
  const [busyProfileId, setBusyProfileId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [dbAvailable, setDbAvailable] = useState(databaseConfigured);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!databaseConfigured) {
      return;
    }

    let cancelled = false;

    async function loadInitialProfiles() {
      try {
        const response = await fetch("/api/workloads", {
          method: "GET",
          cache: "no-store",
        });
        const payload = (await response.json()) as {
          databaseConfigured?: boolean;
          profiles?: SavedWorkloadProfile[];
          message?: string;
        };

        if (cancelled) {
          return;
        }

        if (!response.ok) {
          setDbAvailable(Boolean(payload.databaseConfigured));
          setProfiles([]);
          setErrorMessage(
            payload.message ??
              "Could not load saved profiles from Neon; browser storage fallback remains active.",
          );
          return;
        }

        setDbAvailable(true);
        setProfiles(Array.isArray(payload.profiles) ? payload.profiles : []);
      } catch {
        if (!cancelled) {
          setDbAvailable(false);
          setErrorMessage(
            "Neon PostgreSQL is temporarily unreachable. Local browser fallback remains active.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingList(false);
        }
      }
    }

    void loadInitialProfiles();

    return () => {
      cancelled = true;
    };
  }, [databaseConfigured]);

  async function handleSaveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    if (hasDraftValidationIssues) {
      setErrorMessage(
        "Fix the highlighted workload validation errors before saving a profile.",
      );
      return;
    }

    const trimmedName = profileName.trim();
    if (profileName.length > 0 && trimmedName.length === 0) {
      setErrorMessage(
        "Profile label cannot be only spaces. Enter a label or clear it to auto-name.",
      );
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/workloads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...activeWorkload,
          ...(trimmedName.length > 0 ? { profileName: trimmedName } : {}),
        }),
      });

      const payload = (await response.json()) as {
        profile?: SavedWorkloadProfile;
        message?: string;
      };

      if (!response.ok || !payload.profile) {
        setErrorMessage(
          payload.message ??
            "Failed to save workload profile to Neon PostgreSQL.",
        );
        return;
      }

      const savedProfile = payload.profile;
      setDbAvailable(true);
      setProfiles((prev) => [
        savedProfile,
        ...prev.filter((item) => item.id !== savedProfile.id),
      ]);
      setProfileName("");
      setStatusMessage(
        `Saved "${savedProfile.profileName}" to Neon PostgreSQL for this browser session.`,
      );
    } catch {
      setErrorMessage(
        "Unable to reach the server to save this workload profile. Browser storage fallback remains active.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleLoadProfile(profile: SavedWorkloadProfile) {
    setErrorMessage(null);
    setStatusMessage(null);
    setBusyProfileId(profile.id);

    try {
      const response = await fetch(`/api/workloads/${profile.id}`, {
        method: "GET",
        cache: "no-store",
      });
      const payload = (await response.json()) as {
        profile?: SavedWorkloadProfile;
        message?: string;
      };

      if (!response.ok || !payload.profile) {
        setErrorMessage(
          payload.message ?? "Could not retrieve the selected workload profile.",
        );
        return;
      }

      onLoadProfile(payload.profile.workload);
      setStatusMessage(`Loaded "${payload.profile.profileName}" into the form.`);
    } catch {
      setErrorMessage("Network error while loading the saved profile.");
    } finally {
      setBusyProfileId(null);
    }
  }

  async function handleDeleteProfile(profile: SavedWorkloadProfile) {
    setErrorMessage(null);
    setStatusMessage(null);
    setBusyProfileId(profile.id);

    try {
      const response = await fetch(`/api/workloads/${profile.id}`, {
        method: "DELETE",
      });
      const payload = (await response.json()) as { message?: string };

      if (!response.ok) {
        setErrorMessage(
          payload.message ?? "Could not delete the saved workload profile.",
        );
        return;
      }

      setProfiles((prev) => prev.filter((item) => item.id !== profile.id));
      setConfirmDeleteId((prev) => (prev === profile.id ? null : prev));
      setStatusMessage(`Deleted "${profile.profileName}".`);
    } catch {
      setErrorMessage("Network error while deleting the saved profile.");
    } finally {
      setBusyProfileId(null);
    }
  }

  const currentProviderName =
    getProviderById(activeWorkload.currentProvider)?.name ??
    activeWorkload.currentProvider;
  const currentModelName =
    getModelById(activeWorkload.currentModelId)?.displayName ??
    activeWorkload.currentModelId;

  return (
    <Card id="saved-workloads">
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <CardTitle>Saved Workload Profiles</CardTitle>
          </div>
          <CardDescription>
            Persist snapshots for this anonymous browser session in Neon
            PostgreSQL (browser localStorage remains active as fallback).
          </CardDescription>
        </div>

        <Badge variant={dbAvailable ? "success" : "warning"}>
          {dbAvailable ? "Neon Connected" : "Local Fallback Only"}
        </Badge>
      </CardHeader>

      <CardContent className="space-y-4">
        <form
          onSubmit={handleSaveProfile}
          className="flex flex-col gap-2.5 sm:flex-row sm:items-end"
        >
          <div className="min-w-0 flex-1 space-y-1">
            <label
              htmlFor="workload-profile-name"
              className="block text-xs font-medium text-slate-800"
            >
              Profile Label (optional — auto-named if blank)
            </label>
            <input
              id="workload-profile-name"
              name="profileName"
              type="text"
              maxLength={MAX_PROFILE_NAME_LENGTH}
              value={profileName}
              onChange={(e) => {
                setProfileName(e.target.value);
                if (errorMessage) {
                  setErrorMessage(null);
                }
              }}
              placeholder={`${currentProviderName} · ${currentModelName}`}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 shadow-2xs transition-colors focus:border-indigo-500 focus:outline-2 focus:outline-indigo-500/20"
            />
          </div>

          <button
            type="submit"
            disabled={saving || !databaseConfigured || hasDraftValidationIssues}
            className="inline-flex h-9 w-full shrink-0 items-center justify-center gap-1.5 rounded-lg border border-indigo-600 bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-200 disabled:text-slate-500 sm:w-auto"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{saving ? "Saving..." : "Save to Neon"}</span>
          </button>
        </form>

        {!databaseConfigured ? (
          <p className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-950">
            <code>DATABASE_URL</code> is not configured on the server. Database
            profile saving is disabled while localStorage draft persistence
            continues working automatically.
          </p>
        ) : null}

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

        {statusMessage ? (
          <div
            role="status"
            className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50/80 px-3 py-2 text-xs text-emerald-900"
          >
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
              aria-hidden="true"
            />
            <span>{statusMessage}</span>
          </div>
        ) : null}

        {loadingList ? (
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-4 text-xs text-slate-600">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Loading saved profiles from Neon...</span>
          </div>
        ) : profiles.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-4 py-4 text-center text-xs text-slate-500">
            {databaseConfigured
              ? "No workload profiles saved for this browser session yet."
              : "Configure DATABASE_URL to store and reload named snapshots across sessions."}
          </div>
        ) : (
          <ul className="space-y-2" aria-label="Saved Neon workload profiles">
            {profiles.map((item) => {
              const isBusy = busyProfileId === item.id;
              return (
                <li
                  key={item.id}
                  className="flex flex-col justify-between gap-2.5 rounded-lg border border-slate-200/90 bg-slate-50/50 px-3.5 py-2.5 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="truncate text-xs font-semibold text-slate-900">
                      {item.profileName}
                    </p>
                    <p className="text-[11px] text-slate-600">
                      <span className="font-mono">
                        {formatCompactNumber(item.workload.monthlyRequests)}{" "}
                        req/mo
                      </span>{" "}
                      ·{" "}
                      <span>
                        {item.baselineMonthlySpendUsd !== null
                          ? `Baseline ${formatCurrencyUsd(item.baselineMonthlySpendUsd)}/mo`
                          : "Pricing unavailable"}
                      </span>
                      {item.monthlySavingsUsd !== null &&
                      item.monthlySavingsUsd > 0
                        ? ` · Est. savings ${formatCurrencyUsd(item.monthlySavingsUsd)}/mo`
                        : ""}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleLoadProfile(item)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50"
                    >
                      <FolderOpen className="h-3 w-3" aria-hidden="true" />
                      <span>Load</span>
                    </button>
                    {confirmDeleteId === item.id ? (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeleteProfile(item)}
                          aria-label={`Confirm delete ${item.profileName}`}
                          className="inline-flex items-center gap-1 rounded-md bg-rose-700 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-rose-800 disabled:opacity-50"
                        >
                          <span>Confirm Delete</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(null)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
                        >
                          <span>Cancel</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(item.id)}
                        aria-label={`Delete ${item.profileName}`}
                        className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2 py-1.5 text-[11px] font-medium text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-50"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
