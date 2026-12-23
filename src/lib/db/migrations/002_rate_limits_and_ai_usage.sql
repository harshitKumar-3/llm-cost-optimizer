-- Phase 9: Persistent API rate limiting and daily AI spend cap tracking.
-- Safe additive migration; does not modify existing workload_profiles or captured_leads data.
-- Rollback (if ever needed):
--   DROP TABLE IF EXISTS ai_usage_reservations;
--   DROP TABLE IF EXISTS ai_daily_usage;
--   DROP TABLE IF EXISTS api_rate_limits;

CREATE TABLE IF NOT EXISTS api_rate_limits (
  route_key VARCHAR(32) NOT NULL,
  client_key_hash VARCHAR(64) NOT NULL,
  window_start TIMESTAMPTZ NOT NULL,
  window_seconds INTEGER NOT NULL CHECK (window_seconds >= 1),
  request_count INTEGER NOT NULL DEFAULT 1 CHECK (request_count >= 0),
  expires_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (route_key, client_key_hash, window_start)
);

CREATE INDEX IF NOT EXISTS idx_api_rate_limits_expires_at
  ON api_rate_limits (expires_at);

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
);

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
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_reservations_date_status
  ON ai_usage_reservations (usage_date, status);
