import type { WorkloadInput } from "@/types";

export interface SavedWorkloadProfile {
  id: string;
  profileName: string;
  workload: WorkloadInput;
  baselineMonthlySpendUsd: number | null;
  optimizedMonthlySpendUsd: number | null;
  monthlySavingsUsd: number | null;
  bestRecommendedModelId: string | null;
  analysisStatus: "calculated" | "baseline_unavailable";
  createdAt: string;
  updatedAt: string;
}

export interface LeadCaptureInput {
  name: string;
  workEmail: string;
  company: string;
  message?: string;
}
