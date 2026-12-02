import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { pool } from '../src/config/database.js';
import { aiInvestigationService } from '../src/services/aiInvestigationService.js';
import { remediationService } from '../src/services/remediationService.js';
import { monitoringEngine } from '../src/services/monitoringEngine.js';
import app from '../src/app.js';

const INCIDENT_ID = 'abababab-1111-4111-8111-abababababab';
const INCIDENT_FAIL_ID = 'cdcdcdcd-2222-4222-8222-cdcdcdcdcdcd';
const SERVICE_ID = 'efefefef-3333-4333-8333-efefefefefef';

test('Multi-step agent workflow handles retries, duplicate guard, human approval, execution, and verification', async () => {
  const mockServer = http.createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
  });
  await new Promise((resolve) => mockServer.listen(0, '127.0.0.1', resolve));
  const { port: mockPort } = mockServer.address();
  const mockUrl = `http://127.0.0.1:${mockPort}/health`;

  const originalQuery = pool.query.bind(pool);
  const originalInvKey = aiInvestigationService.apiKey;
  const originalInvFetch = aiInvestigationService.fetchImpl;
  const originalRemKey = remediationService.apiKey;
  const originalRemFetch = remediationService.fetchImpl;
  const originalMonFetch = monitoringEngine.fetchImpl;

  const service = {
    id: SERVICE_ID,
    project_id: '12121212-4444-4444-8444-121212121212',
    name: 'Orders API',
    service_type: 'http_api',
    endpoint_url: mockUrl,
    check_interval_sec: 30,
    status: 'degraded',
    consecutive_failures: 3,
  };

  const runs = [];
  const runSteps = [];
  const investigations = [];
  const plans = [];
  const auditLogs = [];
  const verifications = [];
  const checks = [];

  let runSeq = 0;
  let invSeq = 0;
  let planSeq = 0;

  pool.query = async (sql, params = []) => {
    const normalized = sql.replace(/\s+/g, ' ').trim();

    if (normalized.includes('FROM incidents i') && normalized.includes('WHERE i.id = $1')) {
      const id = params[0];
      if (id !== INCIDENT_ID && id !== INCIDENT_FAIL_ID) return { rows: [], rowCount: 0 };
      return {
        rows: [
          {
            id,
            project_id: service.project_id,
            project_name: 'Orders Core',
            service_id: SERVICE_ID,
            service_name: service.name,
            service_type: service.service_type,
            endpoint_url: service.endpoint_url,
            check_interval_sec: service.check_interval_sec,
            title: id === INCIDENT_ID ? 'Orders API 503 errors' : 'Orders API persistent failure',
            severity: 'high',
            status: 'open',
            summary: 'Service failed 3 consecutive checks.',
            failure_count: 3,
            detected_at: new Date().toISOString(),
          },
        ],
        rowCount: 1,
      };
    }

    if (normalized.includes('FROM agent_runs') && normalized.includes("status IN ('planning', 'running', 'awaiting_approval')")) {
      const active = runs.find(
        (r) =>
          r.incident_id === params[0] &&
          ['planning', 'running', 'awaiting_approval'].includes(r.status)
      );
      return { rows: active ? [active] : [], rowCount: active ? 1 : 0 };
    }

    if (normalized.startsWith('INSERT INTO agent_runs')) {
      runSeq += 1;
      const row = {
        id: `10101010-1111-4111-8111-10101010101${runSeq}`,
        incident_id: params[0],
        incident_title: params[0] === INCIDENT_ID ? 'Orders API 503 errors' : 'Orders API persistent failure',
        investigation_id: null,
        remediation_plan_id: null,
        status: 'planning',
        current_step: 'plan_tasks',
        max_retries: params[1],
        retry_count: 0,
        task_plan: JSON.parse(params[2]),
        reasoning_summary: null,
        error_message: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      runs.unshift(row);
      return { rows: [{ ...row }], rowCount: 1 };
    }

    if (normalized.startsWith('UPDATE agent_runs SET')) {
      const id = params[params.length - 1];
      const run = runs.find((r) => r.id === id);
      if (!run) return { rows: [], rowCount: 0 };
      if (normalized.includes('investigation_id =')) {
        const idx = normalized.split('SET ')[1].split(',').findIndex((s) => s.trim().startsWith('investigation_id'));
        if (idx >= 0) run.investigation_id = params[idx];
      }
      if (normalized.includes('remediation_plan_id =')) {
        const idx = normalized.split('SET ')[1].split(',').findIndex((s) => s.trim().startsWith('remediation_plan_id'));
        if (idx >= 0) run.remediation_plan_id = params[idx];
      }
      if (normalized.includes('status =')) {
        const idx = normalized.split('SET ')[1].split(',').findIndex((s) => s.trim().startsWith('status ='));
        if (idx >= 0) run.status = params[idx];
      }
      if (normalized.includes('current_step =')) {
        const idx = normalized.split('SET ')[1].split(',').findIndex((s) => s.trim().startsWith('current_step ='));
        if (idx >= 0) run.current_step = params[idx];
      }
      if (normalized.includes('retry_count =')) {
        const idx = normalized.split('SET ')[1].split(',').findIndex((s) => s.trim().startsWith('retry_count ='));
        if (idx >= 0) run.retry_count = params[idx];
      }
      if (normalized.includes('task_plan =')) {
        const idx = normalized.split('SET ')[1].split(',').findIndex((s) => s.trim().startsWith('task_plan ='));
        if (idx >= 0) run.task_plan = JSON.parse(params[idx]);
      }
      if (normalized.includes('reasoning_summary =')) {
        const idx = normalized.split('SET ')[1].split(',').findIndex((s) => s.trim().startsWith('reasoning_summary ='));
        if (idx >= 0) run.reasoning_summary = params[idx];
      }
      if (normalized.includes('error_message =')) {
        const idx = normalized.split('SET ')[1].split(',').findIndex((s) => s.trim().startsWith('error_message ='));
        if (idx >= 0) run.error_message = params[idx];
      }
      run.updated_at = new Date().toISOString();
      return { rows: [{ ...run }], rowCount: 1 };
    }

    if (normalized.includes('FROM agent_runs ar') && normalized.includes('WHERE ar.id = $1')) {
      const found = runs.find((r) => r.id === params[0]);
      return { rows: found ? [{ ...found }] : [], rowCount: found ? 1 : 0 };
    }

    if (normalized.includes('FROM agent_runs ar')) {
      return { rows: runs, rowCount: runs.length };
    }

    if (normalized.startsWith('INSERT INTO agent_run_steps')) {
      const step = {
        id: `step-${runSteps.length + 1}`,
        run_id: params[0],
        step_order: params[1],
        step_name: params[2],
        status: params[3],
        attempt: params[4],
        reasoning_summary: params[5],
        output_summary: params[6],
        error_message: params[7],
        started_at: new Date().toISOString(),
        completed_at: new Date().toISOString(),
      };
      runSteps.push(step);
      return { rows: [step], rowCount: 1 };
    }

    if (normalized.includes('FROM agent_run_steps')) {
      const rows = runSteps.filter((s) => s.run_id === params[0]);
      return { rows, rowCount: rows.length };
    }

    if (normalized.includes('FROM monitoring_checks mc')) {
      return { rows: checks, rowCount: checks.length };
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

    if (normalized.includes('FROM monitored_services WHERE id = $1')) {
      return { rows: [{ ...service }], rowCount: 1 };
    }

    if (normalized.startsWith('UPDATE monitored_services SET status =')) {
      service.status = params[0];
      service.consecutive_failures = params[1];
      return { rows: [{ ...service }], rowCount: 1 };
    }

    if (normalized.startsWith("UPDATE incidents SET status = 'resolved'")) {
      return { rows: [], rowCount: 0 };
    }

    if (normalized.startsWith('INSERT INTO ai_investigations')) {
      invSeq += 1;
      const row = {
        id: `20202020-1111-4111-8111-20202020202${invSeq}`,
        incident_id: params[0],
        model: params[1],
        status: params[2],
        root_cause: params[3],
        severity: params[4],
        impact: params[5],
        recommended_steps: JSON.parse(params[6]),
        created_at: new Date().toISOString(),
      };
      investigations.unshift(row);
      return { rows: [row], rowCount: 1 };
    }

    if (normalized.includes('FROM ai_investigations ai') && normalized.includes('WHERE ai.id = $1')) {
      const found = investigations.find((i) => i.id === params[0]);
      return { rows: found ? [found] : [], rowCount: found ? 1 : 0 };
    }

    if (normalized.startsWith('INSERT INTO remediation_plans')) {
      planSeq += 1;
      const row = {
        id: `30303030-1111-4111-8111-30303030303${planSeq}`,
        investigation_id: params[0],
        incident_id: params[1],
        service_id: params[2],
        service_name: service.name,
        title: params[3],
        summary: params[4],
        action_type: params[5],
        risk_level: params[6],
        requires_approval: true,
        status: 'pending_approval',
        steps: JSON.parse(params[7]),
        model: params[8],
        approved_by: null,
        created_at: new Date().toISOString(),
      };
      plans.unshift(row);
      return { rows: [{ ...row }], rowCount: 1 };
    }

    if (normalized.includes('FROM remediation_plans rp') && normalized.includes('WHERE rp.id = $1')) {
      const found = plans.find((p) => p.id === params[0]);
      return { rows: found ? [{ ...found }] : [], rowCount: found ? 1 : 0 };
    }

    if (normalized.startsWith("UPDATE remediation_plans SET status = 'approved'")) {
      const plan = plans.find((p) => p.id === params[1] && p.status === 'pending_approval');
      if (!plan) return { rows: [], rowCount: 0 };
      plan.status = 'approved';
      plan.approved_by = params[0];
      return { rows: [{ ...plan }], rowCount: 1 };
    }

    if (normalized.startsWith('UPDATE remediation_plans SET status = $1')) {
      const plan = plans.find((p) => p.id === params[3]);
      if (plan) {
        plan.status = params[0];
        if (params[1]) plan.execution_output = params[1];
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
        after_status: params[6],
        before_status_code: params[4],
        after_status_code: params[8],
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
      const rows = verifications.filter((v) => v.plan_id === params[0]);
      return { rows, rowCount: rows.length };
    }

    return { rows: [], rowCount: 0 };
  };

  let invFetchAttempt = 0;
  let alwaysFailAi = false;

  aiInvestigationService.apiKey = 'nvapi-mock-key';
  aiInvestigationService.fetchImpl = async () => {
    invFetchAttempt += 1;
    if (alwaysFailAi || invFetchAttempt === 1) {
      return {
        ok: false,
        status: 500,
        async json() {
          return { error: { message: 'Temporary upstream NVIDIA error' } };
        },
      };
    }
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          choices: [
            {
              message: {
                content: JSON.stringify({
                  rootCause: 'Transient connection saturation caused 503 responses.',
                  severity: 'high',
                  impact: 'Order submissions temporarily delayed.',
                  recommendedSteps: ['Reset failure counter', 'Verify Orders API health'],
                }),
              },
            },
          ],
        };
      },
    };
  };

  remediationService.apiKey = 'nvapi-mock-key';
  remediationService.fetchImpl = async () => ({
    ok: true,
    status: 200,
    async json() {
      return {
        choices: [
          {
            message: {
              content: JSON.stringify({
                title: 'Reset Orders API failure counter',
                summary: 'Reset failure counter and recheck endpoint health.',
                actionType: 'reset_failure_counter',
                riskLevel: 'low',
                steps: ['Reset consecutive failures', 'Probe Orders API /health'],
              }),
            },
          },
        ],
      };
    },
  });

  monitoringEngine.fetchImpl = globalThis.fetch;

  const apiServer = app.listen(0);
  const { port } = apiServer.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Start workflow (retries transient 500 on attempt 1, succeeds on attempt 2, pauses at awaiting_approval)
    const startRes = await fetch(`${baseUrl}/api/agent/runs/start/${INCIDENT_ID}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ maxRetries: 2 }),
    });
    assert.equal(startRes.status, 201);
    const startJson = await startRes.json();
    const runId = startJson.data.id;
    assert.equal(startJson.data.status, 'awaiting_approval');
    assert.equal(startJson.data.retry_count, 1);

    // 2. Duplicate run guard -> 409 ConflictError
    const dupRes = await fetch(`${baseUrl}/api/agent/runs/start/${INCIDENT_ID}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(dupRes.status, 409);

    // 3. Safeguard: resume before human approval -> 409 SafeguardBlocked
    const unapprovedRes = await fetch(`${baseUrl}/api/agent/runs/${runId}/resume`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actor: 'alice_sre' }),
    });
    assert.equal(unapprovedRes.status, 409);

    // 4. Approve and execute -> completes workflow and verifies recovery
    const execRes = await fetch(`${baseUrl}/api/agent/runs/${runId}/approve-and-execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actor: 'alice_sre' }),
    });
    assert.equal(execRes.status, 200);
    const execJson = await execRes.json();
    assert.equal(execJson.data.status, 'completed');
    assert.equal(execJson.verification.recovered, true);

    // 5. Inspect full run details
    const detailRes = await fetch(`${baseUrl}/api/agent/runs/${runId}`);
    assert.equal(detailRes.status, 200);
    const detailJson = await detailRes.json();
    assert.ok(detailJson.data.steps.length >= 5);
    assert.equal(detailJson.data.verifications.length, 1);

    // 6. Exceeding retry limit marks run failed cleanly without infinite loop
    alwaysFailAi = true;
    const failRes = await fetch(`${baseUrl}/api/agent/runs/start/${INCIDENT_FAIL_ID}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ maxRetries: 1 }),
    });
    assert.equal(failRes.status, 502);
    const failJson = await failRes.json();
    assert.equal(failJson.run.status, 'failed');
    assert.equal(failJson.run.retry_count, 1);
  } finally {
    pool.query = originalQuery;
    aiInvestigationService.apiKey = originalInvKey;
    aiInvestigationService.fetchImpl = originalInvFetch;
    remediationService.apiKey = originalRemKey;
    remediationService.fetchImpl = originalRemFetch;
    monitoringEngine.fetchImpl = originalMonFetch;
    mockServer.close();
    apiServer.close();
  }
});
