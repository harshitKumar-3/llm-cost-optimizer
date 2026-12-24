# Product Metrics & Instrumentation Plan (`METRICS.md`)

> **Note:** No live user telemetry, conversion rates, or customer numbers are fabricated in this document. All metrics below define the measurement framework for evaluating **LLM Cost Optimizer** after launch.

---

## 1. North Star Metric

**Weekly Qualified Optimization Analyses Completed (`WQOA`)**  
A qualified analysis occurs when a user inputs or extracts a valid non-default workload (via manual sliders or Gemini AI intake) and views a complete, verified cost-saving breakdown (`monthlySavingsUsd > 0` or verified baseline comparison).

**Why it matters:** Raw page views do not indicate value. `WQOA` measures whether engineering teams actually trust the tool enough to model real token volumes and evaluate concrete optimization levers (model downgrade, prompt caching, Batch API, and committed capacity).

---

## 2. Three Supporting Input Metrics

1. **AI Intake Completion & Apply Rate (`%`):** Share of `/api/intake` requests that succeed (`HTTP 200`), avoid unverified/missing blocker states, and result in the user clicking **Apply to workload form**. Measures whether plain-English parsing saves time over manual entry.
2. **Saved & Shared Workload Rate (`%`):** Share of active sessions that either persist a profile to Neon PostgreSQL (`POST /api/workloads`) or copy a PII-free shareable result URL (`?share=1&...`). Signals repeat decision-making and team collaboration.
3. **Qualified Lead Inquiry Rate (`%`):** Share of completed analyses that convert into a validated, non-duplicate `POST /api/leads` submission for an engineering review.

---

## 3. What Should Be Instrumented First

1. **Anonymous Funnel Events (Zero PII):** Track `page_viewed`, `ai_intake_submitted`, `ai_intake_applied`, `workload_analyzed`, `workload_saved`, `share_link_copied`, and `lead_submitted` without storing IP addresses or email text in analytics.
2. **AI Reliability Telemetry:** Monitor `/api/intake` HTTP status distribution (`200`, `400`, `429`, `503`), primary vs. fallback model split (`gemini-3.5-flash-lite` vs. `gemini-3.1-flash-lite`), and daily UTC spend against the `$5.00/day` cap.
3. **Provider/Model Coverage Gaps:** Log which baseline models trigger `baseline_unavailable` or `0 Qualified Options` so future catalog audits prioritize high-demand models.

---

## 4. Pivot-Trigger Metric

**Repeat Return & Share/Save Rate `< 5%` alongside Lead Inquiry Rate `< 0.5%` after `200+` completed analyses.**  
If engineers run one-off estimates and neither save workloads, share links with teammates, nor request reviews, the standalone calculator is acting only as a disposable novelty rather than a workflow tool—triggering a pivot toward SDK/proxy telemetry ingestion or IDE/CI cost-linting plugins.
