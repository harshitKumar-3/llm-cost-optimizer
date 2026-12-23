-- Phase 8: Neon PostgreSQL schema for LLM Cost Optimizer
-- Supports anonymous session-scoped workload profiles and deduplicated lead capture.

CREATE TABLE IF NOT EXISTS workload_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL,
  profile_name VARCHAR(120) NOT NULL,
  current_provider VARCHAR(32) NOT NULL,
  current_model_id VARCHAR(120) NOT NULL,
  monthly_requests BIGINT NOT NULL CHECK (monthly_requests >= 1 AND monthly_requests <= 1000000000),
  avg_input_tokens INTEGER NOT NULL CHECK (avg_input_tokens >= 1 AND avg_input_tokens <= 2000000),
  avg_output_tokens INTEGER NOT NULL CHECK (avg_output_tokens >= 0 AND avg_output_tokens <= 1000000),
  task_type VARCHAR(32) NOT NULL,
  quality_requirement VARCHAR(32) NOT NULL,
  repeated_prefix_share_percent NUMERIC(5, 2) NOT NULL CHECK (repeated_prefix_share_percent >= 0 AND repeated_prefix_share_percent <= 100),
  batch_eligible_share_percent NUMERIC(5, 2) NOT NULL CHECK (batch_eligible_share_percent >= 0 AND batch_eligible_share_percent <= 100),
  baseline_monthly_spend_usd NUMERIC(14, 4),
  optimized_monthly_spend_usd NUMERIC(14, 4),
  monthly_savings_usd NUMERIC(14, 4),
  best_recommended_model_id VARCHAR(120),
  analysis_status VARCHAR(32) NOT NULL CHECK (analysis_status IN ('calculated', 'baseline_unavailable')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workload_profiles_session_updated
  ON workload_profiles (session_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_workload_profiles_provider_model
  ON workload_profiles (current_provider, current_model_id);

CREATE TABLE IF NOT EXISTS captured_leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  work_email VARCHAR(254) NOT NULL,
  normalized_email VARCHAR(254) NOT NULL UNIQUE,
  company VARCHAR(160) NOT NULL,
  message TEXT,
  source_context VARCHAR(64) NOT NULL DEFAULT 'dashboard_lead_form',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_captured_leads_created_at
  ON captured_leads (created_at DESC);
