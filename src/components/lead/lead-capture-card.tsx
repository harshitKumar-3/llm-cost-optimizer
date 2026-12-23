"use client";

import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MailCheck,
  Send,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  leadCaptureRequestSchema,
  MAX_LEAD_COMPANY_LENGTH,
  MAX_LEAD_EMAIL_LENGTH,
  MAX_LEAD_MESSAGE_LENGTH,
  MAX_LEAD_NAME_LENGTH,
} from "@/lib/db/validation";

interface LeadCaptureCardProps {
  databaseConfigured: boolean;
}

type LeadFieldName = "name" | "workEmail" | "company" | "message";
type LeadFieldErrors = Partial<Record<LeadFieldName, string>>;

export function LeadCaptureCard({ databaseConfigured }: LeadCaptureCardProps) {
  const [name, setName] = useState("");
  const [workEmail, setWorkEmail] = useState("");
  const [company, setCompany] = useState("");
  const [message, setMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState<LeadFieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedNotice, setSubmittedNotice] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);
    setSubmittedNotice(null);

    const parsed = leadCaptureRequestSchema.safeParse({
      name,
      workEmail,
      company,
      message,
    });

    if (!parsed.success) {
      const nextErrors: LeadFieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (typeof key === "string" && !(key in nextErrors)) {
          nextErrors[key as LeadFieldName] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      const payload = (await response.json()) as {
        message?: string;
        issues?: Array<{ field?: string; message?: string }>;
        emailNotifications?: {
          confirmationSent?: boolean;
          ownerNotified?: boolean;
        };
      };

      if (!response.ok) {
        if (Array.isArray(payload.issues)) {
          const serverErrors: LeadFieldErrors = {};
          for (const issue of payload.issues) {
            if (issue.field && issue.message) {
              serverErrors[issue.field as LeadFieldName] = issue.message;
            }
          }
          setFieldErrors(serverErrors);
        }
        setSubmitError(
          payload.message ??
            "Could not submit your inquiry right now. Please try again later.",
        );
        return;
      }

      setSubmittedNotice(
        payload.message ??
          "Thank you. Your inquiry has been received for engineering review.",
      );
      setName("");
      setWorkEmail("");
      setCompany("");
      setMessage("");
    } catch {
      setSubmitError(
        "Network error while submitting your inquiry. Please retry shortly.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section id="lead-capture" aria-label="Request an optimization review">
      <Card>
        <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <MailCheck
                className="h-4 w-4 text-indigo-600"
                aria-hidden="true"
              />
              <CardTitle>Request a Workload Optimization Review</CardTitle>
            </div>
            <CardDescription>
              Share your team details for follow-up on model evaluation, caching
              architecture, or custom rate-card verification.
            </CardDescription>
          </div>

          <Badge variant={databaseConfigured ? "success" : "warning"}>
            {databaseConfigured ? "Database Ready" : "Database Offline"}
          </Badge>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {!databaseConfigured ? (
              <div
                role="status"
                className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-950"
              >
                Lead capture storage requires Neon PostgreSQL (
                <code>DATABASE_URL</code> is not configured on the server).
              </div>
            ) : null}

            {submitError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
                  aria-hidden="true"
                />
                <span>{submitError}</span>
              </div>
            ) : null}

            {submittedNotice ? (
              <div
                role="status"
                className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5 text-xs text-emerald-900"
              >
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />
                <span>{submittedNotice}</span>
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="lead-name"
                  className="block text-xs font-medium text-slate-800"
                >
                  Full Name
                </label>
                <input
                  id="lead-name"
                  name="name"
                  type="text"
                  required
                  maxLength={MAX_LEAD_NAME_LENGTH}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, name: undefined }));
                  }}
                  placeholder="Your full name"
                  aria-invalid={Boolean(fieldErrors.name)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 shadow-2xs transition-colors focus:border-indigo-500 focus:outline-2 focus:outline-indigo-500/20"
                />
                {fieldErrors.name ? (
                  <p className="text-[11px] font-medium text-rose-600">
                    {fieldErrors.name}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="lead-work-email"
                  className="block text-xs font-medium text-slate-800"
                >
                  Work Email
                </label>
                <input
                  id="lead-work-email"
                  name="workEmail"
                  type="email"
                  required
                  maxLength={MAX_LEAD_EMAIL_LENGTH}
                  value={workEmail}
                  onChange={(e) => {
                    setWorkEmail(e.target.value);
                    setFieldErrors((prev) => ({
                      ...prev,
                      workEmail: undefined,
                    }));
                  }}
                  placeholder="name@company-domain.com"
                  aria-invalid={Boolean(fieldErrors.workEmail)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 shadow-2xs transition-colors focus:border-indigo-500 focus:outline-2 focus:outline-indigo-500/20"
                />
                {fieldErrors.workEmail ? (
                  <p className="text-[11px] font-medium text-rose-600">
                    {fieldErrors.workEmail}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="lead-company"
                  className="block text-xs font-medium text-slate-800"
                >
                  Company
                </label>
                <input
                  id="lead-company"
                  name="company"
                  type="text"
                  required
                  maxLength={MAX_LEAD_COMPANY_LENGTH}
                  value={company}
                  onChange={(e) => {
                    setCompany(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, company: undefined }));
                  }}
                  placeholder="Your organization or team"
                  aria-invalid={Boolean(fieldErrors.company)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 shadow-2xs transition-colors focus:border-indigo-500 focus:outline-2 focus:outline-indigo-500/20"
                />
                {fieldErrors.company ? (
                  <p className="text-[11px] font-medium text-rose-600">
                    {fieldErrors.company}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="lead-message"
                className="block text-xs font-medium text-slate-800"
              >
                Workload Notes / Questions (optional)
              </label>
              <textarea
                id="lead-message"
                name="message"
                rows={3}
                maxLength={MAX_LEAD_MESSAGE_LENGTH}
                value={message}
                onChange={(e) => {
                  setMessage(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, message: undefined }));
                }}
                placeholder="Share latency SLAs, compliance requirements, or target migration timeline..."
                aria-invalid={Boolean(fieldErrors.message)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 shadow-2xs transition-colors focus:border-indigo-500 focus:outline-2 focus:outline-indigo-500/20"
              />
              {fieldErrors.message ? (
                <p className="text-[11px] font-medium text-rose-600">
                  {fieldErrors.message}
                </p>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-[11px] text-slate-500">
                Contact details are stored privately in PostgreSQL and never
                exposed publicly.
              </p>

              <button
                type="submit"
                disabled={submitting || !databaseConfigured}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 sm:w-auto"
              >
                {submitting ? (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {submitting ? "Submitting..." : "Submit Review Request"}
                </span>
              </button>
            </div>
          </form>
        </CardContent>
      </Card>
    </section>
  );
}
