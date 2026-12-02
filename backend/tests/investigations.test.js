import test from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../src/config/database.js';
import {
  AiInvestigationService,
  aiInvestigationService,
} from '../src/services/aiInvestigationService.js';
import app from '../src/app.js';

const INCIDENT_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const SERVICE_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const PROJECT_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const INVESTIGATION_ID = 'ffffffff-ffff-4fff-8fff-ffffffffffff';

test('AiInvestigationService parses NVIDIA AI JSON completion and builds incident context', async () => {
  let capturedRequest = null;

  const mockFetch = async (url, options) => {
    capturedRequest = { url, options, body: JSON.parse(options.body) };
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          choices: [
            {
              message: {
                content: JSON.stringify({
                  rootCause: 'Upstream PostgreSQL connection pool exhaustion caused 503 responses.',
                  severity: 'high',
                  impact: 'Checkout API requests failed for 3 consecutive health intervals.',
                  recommendedSteps: [
                    'Inspect active database connections in pg_stat_activity.',
                    'Verify connection pool max limit in service configuration.',
                    'Restart degraded worker pods after pool saturation clears.',
                  ],
                }),
              },
            },
          ],
        };
      },
    };
  };

  const service = new AiInvestigationService({
    provider: 'nvidia',
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    apiKey: 'nvapi-test-mock-key',
    model: 'meta/llama-3.1-70b-instruct',
    fetchImpl: mockFetch,
  });

  const result = await service.analyzeIncident({
    incident: {
      id: INCIDENT_ID,
      title: 'Payments API unreachable or returning errors',
      severity: 'high',
      status: 'open',
      failure_count: 3,
      detected_at: '2026-12-02T09:00:00.000Z',
      summary: 'Service failed 3 consecutive checks (HTTP 503).',
      project_name: 'Checkout Core',
    },
    service: {
      id: SERVICE_ID,
      name: 'Payments API',
      service_type: 'http_api',
      endpoint_url: 'https://payments.internal/health',
      check_interval_sec: 30,
    },
    recentChecks: [
      {
        checked_at: '2026-12-02T09:00:00.000Z',
        is_up: false,
        status_code: 503,
        response_time_ms: 412,
        error_message: 'HTTP 503 Service Unavailable',
      },
    ],
  });

  assert.equal(capturedRequest.url, 'https://integrate.api.nvidia.com/v1/chat/completions');
  assert.equal(capturedRequest.body.model, 'meta/llama-3.1-70b-instruct');
  assert.match(capturedRequest.body.messages[1].content, /HTTP 503 Service Unavailable/);
  assert.equal(result.severity, 'high');
  assert.equal(result.recommendedSteps.length, 3);
});

test('Investigations API stores findings with mocked NVIDIA AI response and handles missing key', async () => {
  const originalQuery = pool.query.bind(pool);
  const originalApiKey = aiInvestigationService.apiKey;
  const originalFetch = aiInvestigationService.fetchImpl;

  const savedInvestigations = [];

  pool.query = async (sql, params = []) => {
    const normalized = sql.replace(/\s+/g, ' ').trim();

    if (normalized.includes('FROM incidents i') && normalized.includes('WHERE i.id = $1')) {
      if (params[0] !== INCIDENT_ID) return { rows: [], rowCount: 0 };
      return {
        rows: [
          {
            id: INCIDENT_ID,
            project_id: PROJECT_ID,
            project_name: 'Checkout Core',
            service_id: SERVICE_ID,
            service_name: 'Payments API',
            service_type: 'http_api',
            endpoint_url: 'https://payments.internal/health',
            check_interval_sec: 30,
            title: 'Payments API unreachable or returning errors',
            severity: 'high',
            status: 'open',
            summary: 'Service failed 3 consecutive checks.',
            failure_count: 3,
            source: 'monitoring_engine',
            detected_at: new Date().toISOString(),
            resolved_at: null,
          },
        ],
        rowCount: 1,
      };
    }

    if (normalized.includes('FROM monitoring_checks mc')) {
      return {
        rows: [
          {
            id: 'chk-1',
            service_id: SERVICE_ID,
            status_code: 503,
            response_time_ms: 350,
            is_up: false,
            error_message: 'HTTP 503 Service Unavailable',
            checked_at: new Date().toISOString(),
          },
        ],
        rowCount: 1,
      };
    }

    if (normalized.startsWith('INSERT INTO ai_investigations')) {
      const [incident_id, model, status, root_cause, severity, impact, recommended_steps] = params;
      const row = {
        id: INVESTIGATION_ID,
        incident_id,
        incident_title: 'Payments API unreachable or returning errors',
        incident_status: 'open',
        project_name: 'Checkout Core',
        service_name: 'Payments API',
        model,
        status,
        root_cause,
        severity,
        impact,
        recommended_steps: JSON.parse(recommended_steps),
        error_message: null,
        created_at: new Date().toISOString(),
      };
      savedInvestigations.unshift(row);
      return { rows: [row], rowCount: 1 };
    }

    if (normalized.includes('FROM ai_investigations ai')) {
      return { rows: savedInvestigations, rowCount: savedInvestigations.length };
    }

    return { rows: [], rowCount: 0 };
  };

  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // Missing key returns 503 ConfigurationError
    aiInvestigationService.apiKey = '';
    const missingKeyRes = await fetch(`${baseUrl}/api/investigations/analyze/${INCIDENT_ID}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(missingKeyRes.status, 503);

    // Configured key + mocked NVIDIA response returns 201 and saves investigation
    aiInvestigationService.apiKey = 'nvapi-mock-key';
    aiInvestigationService.fetchImpl = async () => ({
      ok: true,
      status: 200,
      async json() {
        return {
          choices: [
            {
              message: {
                content: JSON.stringify({
                  rootCause: 'Backend container OOM killed during peak traffic.',
                  severity: 'critical',
                  impact: 'All payment authorization calls returned 503.',
                  recommendedSteps: ['Check container memory limits', 'Inspect OOM killer logs'],
                }),
              },
            },
          ],
        };
      },
    });

    const analyzeRes = await fetch(`${baseUrl}/api/investigations/analyze/${INCIDENT_ID}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'meta/llama-3.1-70b-instruct' }),
    });
    assert.equal(analyzeRes.status, 201);
    const analyzeJson = await analyzeRes.json();
    assert.equal(analyzeJson.data.severity, 'critical');
    assert.equal(analyzeJson.data.recommended_steps.length, 2);

    const listRes = await fetch(`${baseUrl}/api/investigations`);
    assert.equal(listRes.status, 200);
    const listJson = await listRes.json();
    assert.equal(listJson.count, 1);
  } finally {
    pool.query = originalQuery;
    aiInvestigationService.apiKey = originalApiKey;
    aiInvestigationService.fetchImpl = originalFetch;
    server.close();
  }
});
