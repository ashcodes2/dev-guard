import type {
  AgentRun,
  AiConfigStatus,
  AiInvestigation,
  Incident,
  MonitoredService,
  MonitoringCheck,
  MonitoringOverview,
  Project,
  ProjectPayload,
  RemediationPlan,
  RemediationVerification,
  ServicePayload,
} from '../types/project';

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code = 'ApiError') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const RAW_API_BASE = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/$/, '');
const API_BASE_URL = RAW_API_BASE
  ? RAW_API_BASE.startsWith('http://') || RAW_API_BASE.startsWith('https://')
    ? RAW_API_BASE
    : `https://${RAW_API_BASE}`
  : '';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const apiKey =
    (typeof window !== 'undefined' ? window.localStorage.getItem('devguard_api_key') : null) ||
    import.meta.env.VITE_DEVGUARD_API_KEY ||
    '';

  const targetUrl = url.startsWith('http') ? url : `${API_BASE_URL}${url}`;

  const response = await fetch(targetUrl, {
    headers: {
      'Content-Type': 'application/json',
      ...(apiKey ? { 'x-api-key': apiKey } : {}),
      ...(options?.headers ?? {}),
    },
    ...options,
  });

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new ApiError(
      'Backend API returned non-JSON response. Check that VITE_API_BASE_URL points to the Render backend.',
      response.status,
      'InvalidApiResponse'
    );
  }

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new ApiError(
      payload.message || 'Request failed. Please check the backend server.',
      response.status,
      payload.error || 'ApiError'
    );
  }

  return payload as T;
}

export const projectsApi = {
  async list(params?: { environment?: string; search?: string }): Promise<Project[]> {
    const query = new URLSearchParams();
    if (params?.environment && params.environment !== 'all') {
      query.set('environment', params.environment);
    }
    if (params?.search?.trim()) {
      query.set('search', params.search.trim());
    }
    const qs = query.toString();
    const res = await request<{ data: Project[] }>(`/api/projects${qs ? `?${qs}` : ''}`);
    return res.data;
  },

  async getById(id: string): Promise<Project> {
    const res = await request<{ data: Project }>(`/api/projects/${id}`);
    return res.data;
  },

  async create(body: ProjectPayload): Promise<Project> {
    const res = await request<{ data: Project }>('/api/projects', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    return res.data;
  },

  async update(id: string, body: Partial<ProjectPayload>): Promise<Project> {
    const res = await request<{ data: Project }>(`/api/projects/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    return res.data;
  },

  async remove(id: string): Promise<{ id: string }> {
    const res = await request<{ data: { id: string } }>(`/api/projects/${id}`, {
      method: 'DELETE',
    });
    return res.data;
  },
};

export const servicesApi = {
  async listByProject(projectId: string): Promise<MonitoredService[]> {
    const res = await request<{ data: MonitoredService[] }>(`/api/projects/${projectId}/services`);
    return res.data;
  },

  async create(projectId: string, body: ServicePayload): Promise<MonitoredService> {
    const res = await request<{ data: MonitoredService }>(`/api/projects/${projectId}/services`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    return res.data;
  },

  async update(serviceId: string, body: Partial<ServicePayload>): Promise<MonitoredService> {
    const res = await request<{ data: MonitoredService }>(`/api/services/${serviceId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    return res.data;
  },

  async remove(serviceId: string): Promise<{ id: string }> {
    const res = await request<{ data: { id: string } }>(`/api/services/${serviceId}`, {
      method: 'DELETE',
    });
    return res.data;
  },
};

export const healthApi = {
  async checkDatabase(): Promise<{ database: string; serverTime?: string }> {
    return request<{ database: string; serverTime?: string }>('/api/health/db');
  },
};

export const monitoringApi = {
  async getOverview(): Promise<MonitoringOverview> {
    const res = await request<{ data: MonitoringOverview }>('/api/monitoring/overview');
    return res.data;
  },

  async getChecks(serviceId?: string, limit = 50): Promise<MonitoringCheck[]> {
    const query = new URLSearchParams();
    if (serviceId) query.set('serviceId', serviceId);
    query.set('limit', String(limit));
    const res = await request<{ data: MonitoringCheck[] }>(`/api/monitoring/checks?${query.toString()}`);
    return res.data;
  },

  async triggerCheck(serviceId: string): Promise<{ check: MonitoringCheck; serviceStatus: string }> {
    const res = await request<{ data: { check: MonitoringCheck; serviceStatus: string } }>(
      `/api/monitoring/check/${serviceId}`,
      { method: 'POST' }
    );
    return res.data;
  },
};

export const incidentsApi = {
  async list(status?: string): Promise<Incident[]> {
    const qs = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
    const res = await request<{ data: Incident[] }>(`/api/incidents${qs}`);
    return res.data;
  },

  async resolve(id: string): Promise<Incident> {
    const res = await request<{ data: Incident }>(`/api/incidents/${id}/resolve`, {
      method: 'PATCH',
    });
    return res.data;
  },
};

export const investigationsApi = {
  async getConfigStatus(): Promise<AiConfigStatus> {
    const res = await request<{ data: AiConfigStatus }>('/api/investigations/config/status');
    return res.data;
  },

  async list(incidentId?: string): Promise<AiInvestigation[]> {
    const qs = incidentId ? `?incidentId=${encodeURIComponent(incidentId)}` : '';
    const res = await request<{ data: AiInvestigation[] }>(`/api/investigations${qs}`);
    return res.data;
  },

  async analyze(incidentId: string, model?: string): Promise<AiInvestigation> {
    const res = await request<{ data: AiInvestigation }>(`/api/investigations/analyze/${incidentId}`, {
      method: 'POST',
      body: JSON.stringify(model ? { model } : {}),
    });
    return res.data;
  },
};

export const remediationsApi = {
  async list(status?: string): Promise<RemediationPlan[]> {
    const qs = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
    const res = await request<{ data: RemediationPlan[] }>(`/api/remediations${qs}`);
    return res.data;
  },

  async getById(id: string): Promise<RemediationPlan> {
    const res = await request<{ data: RemediationPlan }>(`/api/remediations/${id}`);
    return res.data;
  },

  async generate(investigationId: string): Promise<RemediationPlan> {
    const res = await request<{ data: RemediationPlan }>(
      `/api/remediations/generate/${investigationId}`,
      { method: 'POST', body: JSON.stringify({}) }
    );
    return res.data;
  },

  async approve(id: string, actor = 'sre_operator'): Promise<RemediationPlan> {
    const res = await request<{ data: RemediationPlan }>(`/api/remediations/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify({ actor }),
    });
    return res.data;
  },

  async reject(id: string, reason = '', actor = 'sre_operator'): Promise<RemediationPlan> {
    const res = await request<{ data: RemediationPlan }>(`/api/remediations/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ actor, reason }),
    });
    return res.data;
  },

  async execute(id: string, actor = 'sre_operator'): Promise<RemediationPlan> {
    const res = await request<{ data: RemediationPlan }>(`/api/remediations/${id}/execute`, {
      method: 'POST',
      body: JSON.stringify({ actor }),
    });
    return res.data;
  },

  async getVerifications(planId?: string): Promise<RemediationVerification[]> {
    const qs = planId ? `?planId=${encodeURIComponent(planId)}` : '';
    const res = await request<{ data: RemediationVerification[] }>(
      `/api/remediations/verifications${qs}`
    );
    return res.data;
  },
};

export const agentApi = {
  async listRuns(): Promise<AgentRun[]> {
    const res = await request<{ data: AgentRun[] }>('/api/agent/runs');
    return res.data;
  },

  async getRun(runId: string): Promise<AgentRun> {
    const res = await request<{ data: AgentRun }>(`/api/agent/runs/${runId}`);
    return res.data;
  },

  async startWorkflow(incidentId: string): Promise<AgentRun> {
    const res = await request<{ data: AgentRun }>(`/api/agent/runs/start/${incidentId}`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    return res.data;
  },

  async approveAndExecute(runId: string, actor = 'sre_operator'): Promise<AgentRun> {
    const res = await request<{ data: AgentRun }>(`/api/agent/runs/${runId}/approve-and-execute`, {
      method: 'POST',
      body: JSON.stringify({ actor }),
    });
    return res.data;
  },
};
