/**
 * PostgreSQL schema definitions for Neon persistence.
 * Matches src/lib/db/migrations/001_initial_schema.sql and 002_rate_limits_and_ai_usage.sql.
 */
export const DATABASE_MIGRATION_STATEMENTS: readonly string[] = [
  `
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
)
  `.trim(),
  `
CREATE INDEX IF NOT EXISTS idx_workload_profiles_session_updated
  ON workload_profiles (session_id, updated_at DESC)
  `.trim(),
  `
CREATE INDEX IF NOT EXISTS idx_workload_profiles_provider_model
  ON workload_profiles (current_provider, current_model_id)
  `.trim(),
  `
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
)
  `.trim(),
  `
CREATE INDEX IF NOT EXISTS idx_captured_leads_created_at
  ON captured_leads (created_at DESC)
  `.trim(),
  `
CREATE TABLE IF NOT EXISTS api_rate_limits (
  route_key VARCHAR(32) NOT NULL,
  client_key_hash VARCHAR(64) NOT NULL,
  window_start TIMESTAMPTZ NOT NULL,
  window_seconds INTEGER NOT NULL CHECK (window_seconds >= 1),
  request_count INTEGER NOT NULL DEFAULT 1 CHECK (request_count >= 0),
  expires_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (route_key, client_key_hash, window_start)
)
  `.trim(),
  `
CREATE INDEX IF NOT EXISTS idx_api_rate_limits_expires_at
  ON api_rate_limits (expires_at)
  `.trim(),
  `
CREATE TABLE IF NOT EXISTS ai_daily_usage (
  usage_date DATE PRIMARY KEY,
  daily_cap_micro_usd BIGINT NOT NULL CHECK (daily_cap_micro_usd >= 0 AND daily_cap_micro_usd <= 5000000),
  reserved_micro_usd BIGINT NOT NULL DEFAULT 0 CHECK (reserved_micro_usd >= 0),
  settled_micro_usd BIGINT NOT NULL DEFAULT 0 CHECK (settled_micro_usd >= 0),
  active_reservations INTEGER NOT NULL DEFAULT 0 CHECK (active_reservations >= 0),
  completed_requests INTEGER NOT NULL DEFAULT 0 CHECK (completed_requests >= 0),
  failed_requests INTEGER NOT NULL DEFAULT 0 CHECK (failed_requests >= 0),
  total_input_tokens BIGINT NOT NULL DEFAULT 0 CHECK (total_input_tokens >= 0),
  total_output_tokens BIGINT NOT NULL DEFAULT 0 CHECK (total_output_tokens >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)
  `.trim(),
  `
CREATE TABLE IF NOT EXISTS ai_usage_reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usage_date DATE NOT NULL REFERENCES ai_daily_usage(usage_date) ON DELETE CASCADE,
  model_id VARCHAR(80) NOT NULL,
  reserved_micro_usd BIGINT NOT NULL CHECK (reserved_micro_usd >= 0),
  actual_micro_usd BIGINT CHECK (actual_micro_usd >= 0),
  input_tokens INTEGER CHECK (input_tokens >= 0),
  output_tokens INTEGER CHECK (output_tokens >= 0),
  status VARCHAR(24) NOT NULL CHECK (status IN ('reserved', 'completed', 'released')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  settled_at TIMESTAMPTZ
)
  `.trim(),
  `
CREATE INDEX IF NOT EXISTS idx_ai_usage_reservations_date_status
  ON ai_usage_reservations (usage_date, status)
  `.trim(),
];

export const DATABASE_SCHEMA_SQL = `${DATABASE_MIGRATION_STATEMENTS.join(";\n\n")};`;
