export type Environment = 'production' | 'staging' | 'development';
export type ProjectStatus = 'healthy' | 'degraded' | 'critical' | 'paused';
export type ServiceType = 'http_api' | 'worker' | 'database' | 'queue' | 'gateway';
export type ServiceStatus = 'active' | 'paused' | 'degraded';

export interface MonitoredService {
  id: string;
  project_id: string;
  name: string;
  service_type: ServiceType;
  endpoint_url: string;
  check_interval_sec: number;
  status: ServiceStatus;
  created_at: string;
  updated_at: string;
}

export interface Project {
  id: string;
  name: string;
  slug: string;
  description: string;
  environment: Environment;
  owner_team: string;
  status: ProjectStatus;
  service_count: number;
  created_at: string;
  updated_at: string;
  services?: MonitoredService[];
}

export interface ProjectPayload {
  name: string;
  slug?: string;
  description?: string;
  environment: Environment;
  ownerTeam: string;
  status?: ProjectStatus;
}

export interface ServicePayload {
  name: string;
  serviceType: ServiceType;
  endpointUrl: string;
  checkIntervalSec: number;
  status?: ServiceStatus;
}

export interface ServiceSummary {
  id: string;
  project_id: string;
  project_name: string;
  name: string;
  service_type: ServiceType;
  endpoint_url: string;
  check_interval_sec: number;
  status: ServiceStatus;
  consecutive_failures: number;
  last_checked_at: string | null;
  total_checks: number;
  successful_checks: number;
  failed_checks: number;
  avg_response_time_ms: number;
  last_status_code: number | null;
  last_is_up: boolean | null;
  uptime_percent: number | null;
}

export interface MonitoringCheck {
  id: string;
  service_id: string;
  service_name: string;
  endpoint_url: string;
  project_name: string;
  status_code: number | null;
  response_time_ms: number;
  is_up: boolean;
  error_message: string | null;
  checked_at: string;
}

export interface Incident {
  id: string;
  project_id: string;
  project_name: string | null;
  service_id: string | null;
  service_name: string | null;
  title: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  status: 'open' | 'resolved';
  summary: string | null;
  failure_count: number;
  source: string;
  detected_at: string;
  resolved_at: string | null;
}

export interface MonitoringOverview {
  summary: {
    totalServices: number;
    activeServices: number;
    degradedServices: number;
    pausedServices: number;
    openIncidents: number;
    avgUptimePercent: number | null;
    avgResponseTimeMs: number;
  };
  services: ServiceSummary[];
  recentChecks: MonitoringCheck[];
  openIncidents: Incident[];
}

export interface AiInvestigation {
  id: string;
  incident_id: string;
  incident_title: string;
  incident_status: string;
  project_name: string | null;
  service_name: string | null;
  model: string;
  status: 'completed' | 'failed';
  root_cause: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  impact: string;
  recommended_steps: string[];
  error_message: string | null;
  created_at: string;
}

export interface AiConfigStatus {
  configured: boolean;
  model: string;
  provider: string;
}

export type RemediationStatus =
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'executing'
  | 'executed'
  | 'unsuccessful'
  | 'failed';

export interface RemediationVerification {
  id: string;
  plan_id: string;
  service_id: string | null;
  plan_title?: string;
  action_type?: string;
  plan_status?: string;
  execution_output?: string | null;
  service_name?: string | null;
  endpoint_url?: string | null;
  before_status: string;
  before_failures: number;
  before_status_code: number | null;
  before_response_time_ms: number | null;
  after_status: string;
  after_failures: number;
  after_status_code: number | null;
  after_response_time_ms: number | null;
  recovered: boolean;
  verification_status: 'verified_recovered' | 'verification_failed';
  rollback_recommendation: string | null;
  ai_used: boolean;
  verified_at: string;
}

export interface RemediationAuditLog {
  id: string;
  plan_id: string;
  event_type: string;
  actor: string;
  details: string;
  created_at: string;
}

export interface RemediationPlan {
  id: string;
  investigation_id: string;
  incident_id: string;
  service_id: string | null;
  incident_title?: string;
  service_name?: string | null;
  project_name?: string | null;
  title: string;
  summary: string;
  action_type: string;
  risk_level: 'low' | 'medium' | 'high';
  requires_approval: boolean;
  status: RemediationStatus;
  steps: string[];
  approved_by: string | null;
  approved_at: string | null;
  rejected_by: string | null;
  rejected_at: string | null;
  rejection_reason: string | null;
  executed_at: string | null;
  execution_output: string | null;
  model: string;
  created_at: string;
  auditLogs?: RemediationAuditLog[];
  verifications?: RemediationVerification[];
}

export type AgentRunStatus =
  | 'planning'
  | 'running'
  | 'awaiting_approval'
  | 'completed'
  | 'unsuccessful'
  | 'failed';

export interface AgentTaskPlanItem {
  id: string;
  title: string;
  status: 'pending' | 'in_progress' | 'completed' | 'awaiting_approval' | 'failed' | 'skipped';
}

export interface AgentRunStep {
  id: string;
  run_id: string;
  step_order: number;
  step_name: string;
  status: string;
  attempt: number;
  reasoning_summary: string | null;
  output_summary: string | null;
  error_message: string | null;
  started_at: string;
  completed_at: string | null;
}

export interface AgentRun {
  id: string;
  incident_id: string;
  investigation_id: string | null;
  remediation_plan_id: string | null;
  incident_title?: string;
  incident_status?: string;
  service_name?: string | null;
  remediation_title?: string | null;
  remediation_status?: string | null;
  remediation_action_type?: string | null;
  approved_by?: string | null;
  execution_output?: string | null;
  status: AgentRunStatus;
  current_step: string | null;
  max_retries: number;
  retry_count: number;
  task_plan: AgentTaskPlanItem[];
  reasoning_summary: string | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
  steps?: AgentRunStep[];
  investigation?: AiInvestigation | null;
  remediationPlan?: RemediationPlan | null;
  auditLogs?: RemediationAuditLog[];
  verifications?: RemediationVerification[];
}
