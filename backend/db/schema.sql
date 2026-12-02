-- DevGuard AI PostgreSQL schema
-- Phase: Monitoring Engine, Checks, and Automated Incident Detection

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  slug VARCHAR(120) NOT NULL UNIQUE,
  description TEXT DEFAULT '',
  environment VARCHAR(32) NOT NULL DEFAULT 'production',
  owner_team VARCHAR(80) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'healthy',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS monitored_services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name VARCHAR(120) NOT NULL,
  service_type VARCHAR(48) NOT NULL DEFAULT 'http_api',
  endpoint_url VARCHAR(500) NOT NULL,
  check_interval_sec INTEGER NOT NULL DEFAULT 60,
  status VARCHAR(32) NOT NULL DEFAULT 'active',
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  last_checked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_check_interval_positive CHECK (check_interval_sec >= 10 AND check_interval_sec <= 3600)
);

ALTER TABLE monitored_services ADD COLUMN IF NOT EXISTS consecutive_failures INTEGER NOT NULL DEFAULT 0;
ALTER TABLE monitored_services ADD COLUMN IF NOT EXISTS last_checked_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS monitoring_checks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id UUID NOT NULL REFERENCES monitored_services(id) ON DELETE CASCADE,
  status_code INTEGER,
  response_time_ms INTEGER NOT NULL,
  is_up BOOLEAN NOT NULL,
  error_message TEXT,
  checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  service_id UUID REFERENCES monitored_services(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  severity VARCHAR(24) NOT NULL DEFAULT 'medium',
  status VARCHAR(32) NOT NULL DEFAULT 'open',
  summary TEXT,
  failure_count INTEGER NOT NULL DEFAULT 1,
  source VARCHAR(32) NOT NULL DEFAULT 'monitoring_engine',
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

ALTER TABLE incidents ADD COLUMN IF NOT EXISTS service_id UUID REFERENCES monitored_services(id) ON DELETE CASCADE;
ALTER TABLE incidents ADD COLUMN IF NOT EXISTS failure_count INTEGER NOT NULL DEFAULT 1;
ALTER TABLE incidents ADD COLUMN IF NOT EXISTS source VARCHAR(32) NOT NULL DEFAULT 'monitoring_engine';

CREATE INDEX IF NOT EXISTS idx_projects_environment ON projects(environment);
CREATE INDEX IF NOT EXISTS idx_monitored_services_project_id ON monitored_services(project_id);
CREATE INDEX IF NOT EXISTS idx_monitored_services_status ON monitored_services(status);
CREATE INDEX IF NOT EXISTS idx_monitoring_checks_service_id ON monitoring_checks(service_id);
CREATE INDEX IF NOT EXISTS idx_monitoring_checks_checked_at ON monitoring_checks(checked_at DESC);
CREATE INDEX IF NOT EXISTS idx_incidents_project_id ON incidents(project_id);
CREATE INDEX IF NOT EXISTS idx_incidents_service_id ON incidents(service_id);
CREATE INDEX IF NOT EXISTS idx_incidents_status ON incidents(status);

CREATE TABLE IF NOT EXISTS ai_investigations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
  model VARCHAR(120) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'completed',
  root_cause TEXT NOT NULL,
  severity VARCHAR(24) NOT NULL,
  impact TEXT NOT NULL,
  recommended_steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  raw_context JSONB,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_investigations_incident_id ON ai_investigations(incident_id);
CREATE INDEX IF NOT EXISTS idx_ai_investigations_created_at ON ai_investigations(created_at DESC);

CREATE TABLE IF NOT EXISTS remediation_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  investigation_id UUID NOT NULL REFERENCES ai_investigations(id) ON DELETE CASCADE,
  incident_id UUID NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
  service_id UUID REFERENCES monitored_services(id) ON DELETE SET NULL,
  title VARCHAR(200) NOT NULL,
  summary TEXT NOT NULL,
  action_type VARCHAR(48) NOT NULL DEFAULT 'manual_runbook',
  risk_level VARCHAR(24) NOT NULL DEFAULT 'low',
  requires_approval BOOLEAN NOT NULL DEFAULT TRUE,
  status VARCHAR(32) NOT NULL DEFAULT 'pending_approval',
  steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  approved_by VARCHAR(120),
  approved_at TIMESTAMPTZ,
  rejected_by VARCHAR(120),
  rejected_at TIMESTAMPTZ,
  rejection_reason TEXT,
  executed_at TIMESTAMPTZ,
  execution_output TEXT,
  model VARCHAR(120) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS remediation_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id UUID NOT NULL REFERENCES remediation_plans(id) ON DELETE CASCADE,
  event_type VARCHAR(48) NOT NULL,
  actor VARCHAR(120) NOT NULL DEFAULT 'system',
  details TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_remediation_plans_status ON remediation_plans(status);
CREATE INDEX IF NOT EXISTS idx_remediation_plans_incident_id ON remediation_plans(incident_id);
CREATE INDEX IF NOT EXISTS idx_remediation_audit_logs_plan_id ON remediation_audit_logs(plan_id);

CREATE TABLE IF NOT EXISTS remediation_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id UUID NOT NULL REFERENCES remediation_plans(id) ON DELETE CASCADE,
  service_id UUID REFERENCES monitored_services(id) ON DELETE SET NULL,
  before_status VARCHAR(32) NOT NULL,
  before_failures INTEGER NOT NULL DEFAULT 0,
  before_status_code INTEGER,
  before_response_time_ms INTEGER,
  after_status VARCHAR(32) NOT NULL,
  after_failures INTEGER NOT NULL DEFAULT 0,
  after_status_code INTEGER,
  after_response_time_ms INTEGER,
  recovered BOOLEAN NOT NULL,
  verification_status VARCHAR(32) NOT NULL,
  rollback_recommendation TEXT,
  ai_used BOOLEAN NOT NULL DEFAULT FALSE,
  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_remediation_verifications_plan_id ON remediation_verifications(plan_id);
CREATE INDEX IF NOT EXISTS idx_remediation_verifications_verified_at ON remediation_verifications(verified_at DESC);

CREATE TABLE IF NOT EXISTS agent_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
  investigation_id UUID REFERENCES ai_investigations(id) ON DELETE SET NULL,
  remediation_plan_id UUID REFERENCES remediation_plans(id) ON DELETE SET NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'planning',
  current_step VARCHAR(64),
  max_retries INTEGER NOT NULL DEFAULT 2,
  retry_count INTEGER NOT NULL DEFAULT 0,
  task_plan JSONB NOT NULL DEFAULT '[]'::jsonb,
  reasoning_summary TEXT,
  error_message TEXT,
  idempotency_key VARCHAR(160) UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS agent_run_steps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID NOT NULL REFERENCES agent_runs(id) ON DELETE CASCADE,
  step_order INTEGER NOT NULL,
  step_name VARCHAR(64) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'pending',
  attempt INTEGER NOT NULL DEFAULT 1,
  reasoning_summary TEXT,
  output_summary TEXT,
  error_message TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_agent_runs_incident_id ON agent_runs(incident_id);
CREATE INDEX IF NOT EXISTS idx_agent_runs_status ON agent_runs(status);
CREATE INDEX IF NOT EXISTS idx_agent_run_steps_run_id ON agent_run_steps(run_id);
