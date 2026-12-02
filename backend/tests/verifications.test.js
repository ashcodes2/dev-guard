import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { pool } from '../src/config/database.js';
import { remediationService } from '../src/services/remediationService.js';
import app from '../src/app.js';

const PLAN_OK_ID = '66666666-1111-4111-8111-666666666661';
const PLAN_FAIL_ID = '66666666-2222-4222-8222-666666666662';
const SERVICE_ID = '77777777-3333-4333-8333-777777777773';

test('Post execution verification handles successful recovery, failed verification with AI rollback advice, and rollback safeguards', async () => {
  let serviceHealthy = true;
  const mockServer = http.createServer((_req, res) => {
    res.writeHead(serviceHealthy ? 200 : 503, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: serviceHealthy }));
  });
  await new Promise((resolve) => mockServer.listen(0, '127.0.0.1', resolve));
  const { port: mockPort } = mockServer.address();
  const mockUrl = `http://127.0.0.1:${mockPort}/health`;

  const originalQuery = pool.query.bind(pool);
  const originalApiKey = remediationService.apiKey;
  const originalFetch = remediationService.fetchImpl;

  const service = {
    id: SERVICE_ID,
    project_id: '88888888-4444-4444-8444-888888888884',
    name: 'Checkout Gateway',
    service_type: 'gateway',
    endpoint_url: mockUrl,
    check_interval_sec: 30,
    status: 'degraded',
    consecutive_failures: 3,
  };

  const plans = [
    {
      id: PLAN_OK_ID,
      investigation_id: '99999999-1111-4111-8111-999999999991',
      incident_id: 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaa1',
      service_id: SERVICE_ID,
      service_name: service.name,
      title: 'Reset Checkout Gateway counter',
      summary: 'Reset failure counter and recheck endpoint.',
      action_type: 'reset_failure_counter',
      risk_level: 'low',
      status: 'approved',
      approved_by: 'alice_sre',
      execution_output: null,
    },
    {
      id: PLAN_FAIL_ID,
      investigation_id: '99999999-1111-4111-8111-999999999991',
      incident_id: 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaa1',
      service_id: SERVICE_ID,
      service_name: service.name,
      title: 'Probe Checkout Gateway after outage',
      summary: 'Reset counter and verify gateway recovery.',
      action_type: 'reset_failure_counter',
      risk_level: 'low',
      status: 'approved',
      approved_by: 'alice_sre',
      execution_output: null,
    },
  ];
  const verifications = [];
  const auditLogs = [];
  const checks = [
    {
      id: 'chk-initial',
      service_id: SERVICE_ID,
      status_code: 503,
      response_time_ms: 210,
      is_up: false,
      error_message: 'HTTP 503',
      checked_at: new Date().toISOString(),
    },
  ];

  let aiCalls = 0;
  remediationService.apiKey = 'nvapi-mock-key';
  remediationService.fetchImpl = async (url, options) => {
    if (String(url).includes('chat/completions')) {
      aiCalls += 1;
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    recommendation:
                      'Rollback the latest Checkout Gateway config change and route traffic to standby.',
                  }),
                },
              },
            ],
          };
        },
      };
    }
    return globalThis.fetch(url, options);
  };

  pool.query = async (sql, params = []) => {
    const normalized = sql.replace(/\s+/g, ' ').trim();

    if (normalized.includes('FROM remediation_plans rp') && normalized.includes('WHERE rp.id = $1')) {
      const found = plans.find((p) => p.id === params[0]);
      return { rows: found ? [{ ...found }] : [], rowCount: found ? 1 : 0 };
    }

    if (normalized.includes('FROM monitored_services WHERE id = $1')) {
      return { rows: [{ ...service }], rowCount: 1 };
    }

    if (normalized.includes('FROM monitoring_checks mc')) {
      return { rows: checks.slice(0, params[1] || 15), rowCount: checks.length };
    }

    if (normalized.startsWith('INSERT INTO monitoring_checks')) {
      const row = {
        id: `chk-${checks.length + 1}`,
        service_id: params[0],
        status_code: params[1],
        response_time_ms: params[2],
        is_up: params[3],
        error_message: params[4],
        checked_at: new Date().toISOString(),
      };
      checks.unshift(row);
      return { rows: [row], rowCount: 1 };
    }

    if (normalized.startsWith('UPDATE monitored_services SET status =')) {
      service.status = params[0];
      service.consecutive_failures = params[1];
      return { rows: [{ ...service }], rowCount: 1 };
    }

    if (normalized.startsWith("UPDATE incidents SET status = 'resolved'")) {
      return { rows: [], rowCount: 0 };
    }

    if (normalized.includes('FROM incidents') && normalized.includes("status = 'open'")) {
      return { rows: [], rowCount: 0 };
    }

    if (normalized.startsWith('INSERT INTO incidents')) {
      return { rows: [{ id: 'inc-new' }], rowCount: 1 };
    }

    if (normalized.startsWith('UPDATE remediation_plans SET status = $1')) {
      const [status, executionOutput, executed, id] = params;
      const plan = plans.find((p) => p.id === id);
      if (plan) {
        plan.status = status;
        if (executionOutput) plan.execution_output = executionOutput;
        if (executed) plan.executed_at = new Date().toISOString();
      }
      return { rows: plan ? [{ ...plan }] : [], rowCount: plan ? 1 : 0 };
    }

    if (normalized.startsWith('INSERT INTO remediation_audit_logs')) {
      const log = {
        id: `log-${auditLogs.length + 1}`,
        plan_id: params[0],
        event_type: params[1],
        actor: params[2],
        details: params[3],
        created_at: new Date().toISOString(),
      };
      auditLogs.unshift(log);
      return { rows: [log], rowCount: 1 };
    }

    if (normalized.includes('FROM remediation_audit_logs')) {
      const rows = auditLogs.filter((l) => l.plan_id === params[0]);
      return { rows, rowCount: rows.length };
    }

    if (normalized.startsWith('INSERT INTO remediation_verifications')) {
      const row = {
        id: `ver-${verifications.length + 1}`,
        plan_id: params[0],
        service_id: params[1],
        before_status: params[2],
        before_failures: params[3],
        before_status_code: params[4],
        before_response_time_ms: params[5],
        after_status: params[6],
        after_failures: params[7],
        after_status_code: params[8],
        after_response_time_ms: params[9],
        recovered: params[10],
        verification_status: params[11],
        rollback_recommendation: params[12],
        ai_used: params[13],
        verified_at: new Date().toISOString(),
      };
      verifications.unshift(row);
      return { rows: [row], rowCount: 1 };
    }

    if (normalized.includes('FROM remediation_verifications rv')) {
      const rows = params[0] && String(params[0]).includes('-')
        ? verifications.filter((v) => v.plan_id === params[0])
        : verifications;
      return { rows, rowCount: rows.length };
    }

    return { rows: [], rowCount: 0 };
  };

  const apiServer = app.listen(0);
  const { port: apiPort } = apiServer.address();
  const baseUrl = `http://127.0.0.1:${apiPort}`;

  try {
    // 1. Successful recovery -> NVIDIA AI should NOT be called
    serviceHealthy = true;
    const okRes = await fetch(`${baseUrl}/api/remediations/${PLAN_OK_ID}/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actor: 'alice_sre' }),
    });
    assert.equal(okRes.status, 200);
    const okJson = await okRes.json();
    assert.equal(okJson.data.status, 'executed');
    assert.equal(okJson.verification.recovered, true);
    assert.equal(okJson.verification.verification_status, 'verified_recovered');
    assert.equal(aiCalls, 0);

    // 2. Failed verification -> plan marked unsuccessful + NVIDIA AI generates rollback advice
    serviceHealthy = false;
    const failRes = await fetch(`${baseUrl}/api/remediations/${PLAN_FAIL_ID}/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actor: 'alice_sre' }),
    });
    assert.equal(failRes.status, 200);
    const failJson = await failRes.json();
    assert.equal(failJson.data.status, 'unsuccessful');
    assert.equal(failJson.verification.recovered, false);
    assert.equal(failJson.verification.verification_status, 'verification_failed');
    assert.equal(failJson.verification.ai_used, true);
    assert.match(failJson.verification.rollback_recommendation, /Rollback/);
    assert.equal(aiCalls, 1);

    // 3. Safeguard: re-executing an unsuccessful plan without new approval is blocked with 409
    const reExecRes = await fetch(`${baseUrl}/api/remediations/${PLAN_FAIL_ID}/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actor: 'alice_sre' }),
    });
    assert.equal(reExecRes.status, 409);

    // 4. Verification history endpoint returns both records
    const historyRes = await fetch(`${baseUrl}/api/remediations/verifications`);
    assert.equal(historyRes.status, 200);
    const historyJson = await historyRes.json();
    assert.equal(historyJson.count, 2);
  } finally {
    pool.query = originalQuery;
    remediationService.apiKey = originalApiKey;
    remediationService.fetchImpl = originalFetch;
    mockServer.close();
    apiServer.close();
  }
});
