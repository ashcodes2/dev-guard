import test from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../src/config/database.js';
import { remediationService } from '../src/services/remediationService.js';
import { monitoringEngine } from '../src/services/monitoringEngine.js';
import app from '../src/app.js';

const INVESTIGATION_ID = '11111111-aaaa-4aaa-8aaa-111111111111';
const INCIDENT_ID = '22222222-bbbb-4bbb-8bbb-222222222222';
const SERVICE_ID = '33333333-cccc-4ccc-8ccc-333333333333';

test('Remediation workflow enforces explicit approval, executes safe actions, and records audit logs', async () => {
  const originalQuery = pool.query.bind(pool);
  const originalApiKey = remediationService.apiKey;
  const originalFetch = remediationService.fetchImpl;
  const originalEngineFetch = monitoringEngine.fetchImpl;

  monitoringEngine.fetchImpl = async () => ({
    ok: true,
    status: 200,
    statusText: 'OK',
  });

  const plans = [];
  const auditLogs = [];
  let planCounter = 0;

  pool.query = async (sql, params = []) => {
    const normalized = sql.replace(/\s+/g, ' ').trim();

    if (normalized.includes('FROM ai_investigations ai') && normalized.includes('WHERE ai.id = $1')) {
      if (params[0] !== INVESTIGATION_ID) return { rows: [], rowCount: 0 };
      return {
        rows: [
          {
            id: INVESTIGATION_ID,
            incident_id: INCIDENT_ID,
            incident_title: 'Auth API degraded',
            incident_status: 'open',
            root_cause: 'Transient upstream spike triggered consecutive failures.',
            severity: 'high',
            impact: 'Login requests delayed.',
            recommended_steps: ['Verify endpoint health', 'Reset failure counter'],
          },
        ],
        rowCount: 1,
      };
    }

    if (normalized.includes('FROM incidents i') && normalized.includes('WHERE i.id = $1')) {
      return {
        rows: [
          {
            id: INCIDENT_ID,
            project_id: '44444444-dddd-4ddd-8ddd-444444444444',
            service_id: SERVICE_ID,
            title: 'Auth API degraded',
            status: 'open',
          },
        ],
        rowCount: 1,
      };
    }

    if (normalized.includes('FROM monitored_services WHERE id = $1')) {
      return {
        rows: [
          {
            id: SERVICE_ID,
            name: 'Auth API',
            endpoint_url: 'https://auth.internal/health',
            status: 'degraded',
          },
        ],
        rowCount: 1,
      };
    }

    if (normalized.startsWith('UPDATE monitored_services SET status =')) {
      return { rows: [{ id: SERVICE_ID, status: params[0], consecutive_failures: params[1] }], rowCount: 1 };
    }

    if (normalized.startsWith('INSERT INTO remediation_plans')) {
      planCounter += 1;
      const [investigation_id, incident_id, service_id, title, summary, action_type, risk_level, steps, model] = params;
      const row = {
        id: `55555555-eeee-4eee-8eee-55555555555${planCounter}`,
        investigation_id,
        incident_id,
        service_id,
        title,
        summary,
        action_type,
        risk_level,
        requires_approval: true,
        status: 'pending_approval',
        steps: JSON.parse(steps),
        approved_by: null,
        approved_at: null,
        rejected_by: null,
        rejected_at: null,
        rejection_reason: null,
        executed_at: null,
        execution_output: null,
        model,
        created_at: new Date().toISOString(),
      };
      plans.unshift(row);
      return { rows: [row], rowCount: 1 };
    }

    if (normalized.includes('FROM remediation_plans rp') && normalized.includes('WHERE rp.id = $1')) {
      const found = plans.find((p) => p.id === params[0]);
      return { rows: found ? [{ ...found }] : [], rowCount: found ? 1 : 0 };
    }

    if (normalized.includes('FROM remediation_plans rp')) {
      return { rows: plans, rowCount: plans.length };
    }

    if (normalized.startsWith("UPDATE remediation_plans SET status = 'approved'")) {
      const [actor, id] = params;
      const plan = plans.find((p) => p.id === id && p.status === 'pending_approval');
      if (!plan) return { rows: [], rowCount: 0 };
      plan.status = 'approved';
      plan.approved_by = actor;
      plan.approved_at = new Date().toISOString();
      return { rows: [{ ...plan }], rowCount: 1 };
    }

    if (normalized.startsWith("UPDATE remediation_plans SET status = 'rejected'")) {
      const [actor, reason, id] = params;
      const plan = plans.find((p) => p.id === id && p.status === 'pending_approval');
      if (!plan) return { rows: [], rowCount: 0 };
      plan.status = 'rejected';
      plan.rejected_by = actor;
      plan.rejection_reason = reason;
      plan.rejected_at = new Date().toISOString();
      return { rows: [{ ...plan }], rowCount: 1 };
    }

    if (normalized.startsWith('UPDATE remediation_plans SET status = $1')) {
      const [status, executionOutput, executed, id] = params;
      const plan = plans.find((p) => p.id === id);
      if (!plan) return { rows: [], rowCount: 0 };
      plan.status = status;
      if (executionOutput) plan.execution_output = executionOutput;
      if (executed) plan.executed_at = new Date().toISOString();
      return { rows: [{ ...plan }], rowCount: 1 };
    }

    if (normalized.startsWith('INSERT INTO remediation_audit_logs')) {
      const [plan_id, event_type, actor, details] = params;
      const log = {
        id: `log-${auditLogs.length + 1}`,
        plan_id,
        event_type,
        actor,
        details,
        created_at: new Date().toISOString(),
      };
      auditLogs.unshift(log);
      return { rows: [log], rowCount: 1 };
    }

    if (normalized.includes('FROM remediation_audit_logs')) {
      const filtered = auditLogs.filter((l) => l.plan_id === params[0]);
      return { rows: filtered, rowCount: filtered.length };
    }

    if (normalized.startsWith('INSERT INTO monitoring_checks')) {
      return {
        rows: [
          {
            id: 'chk-1',
            service_id: params[0],
            status_code: params[1],
            response_time_ms: params[2],
            is_up: params[3],
            error_message: params[4],
            checked_at: new Date().toISOString(),
          },
        ],
        rowCount: 1,
      };
    }

    if (normalized.startsWith('INSERT INTO remediation_verifications')) {
      return {
        rows: [
          {
            id: 'ver-1',
            plan_id: params[0],
            recovered: params[10],
            verification_status: params[11],
          },
        ],
        rowCount: 1,
      };
    }

    return { rows: [], rowCount: 0 };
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
                title: 'Reset Auth API failure counter',
                summary: 'Safely clear transient failure counter and restore active status.',
                actionType: 'reset_failure_counter',
                riskLevel: 'low',
                steps: ['Confirm upstream recovery', 'Reset consecutive failure counter'],
              }),
            },
          },
        ],
      };
    },
  });

  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Generate plan
    const genRes = await fetch(`${baseUrl}/api/remediations/generate/${INVESTIGATION_ID}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(genRes.status, 201);
    const genJson = await genRes.json();
    const planId = genJson.data.id;
    assert.equal(genJson.data.status, 'pending_approval');

    // 2. Safeguard: executing before approval MUST be blocked with 409
    const blockedRes = await fetch(`${baseUrl}/api/remediations/${planId}/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actor: 'test_operator' }),
    });
    assert.equal(blockedRes.status, 409);

    // 3. Approve plan
    const approveRes = await fetch(`${baseUrl}/api/remediations/${planId}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actor: 'alice_sre' }),
    });
    assert.equal(approveRes.status, 200);
    const approveJson = await approveRes.json();
    assert.equal(approveJson.data.status, 'approved');

    // 4. Execute approved safe action
    const execRes = await fetch(`${baseUrl}/api/remediations/${planId}/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actor: 'alice_sre' }),
    });
    assert.equal(execRes.status, 200);
    const execJson = await execRes.json();
    assert.equal(execJson.data.status, 'executed');

    // 5. Verify complete audit trail
    const detailRes = await fetch(`${baseUrl}/api/remediations/${planId}`);
    assert.equal(detailRes.status, 200);
    const detailJson = await detailRes.json();
    const eventTypes = detailJson.data.auditLogs.map((l) => l.event_type);
    assert.ok(eventTypes.includes('generated'));
    assert.ok(eventTypes.includes('safeguard_blocked'));
    assert.ok(eventTypes.includes('approved'));
    assert.ok(eventTypes.includes('execution_started'));
    assert.ok(eventTypes.includes('execution_succeeded'));

    // 6. Generate second plan and reject it -> execution remains blocked
    const gen2Res = await fetch(`${baseUrl}/api/remediations/generate/${INVESTIGATION_ID}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    const plan2Id = (await gen2Res.json()).data.id;
    const rejectRes = await fetch(`${baseUrl}/api/remediations/${plan2Id}/reject`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actor: 'bob_sre', reason: 'Not needed' }),
    });
    assert.equal(rejectRes.status, 200);

    const execRejected = await fetch(`${baseUrl}/api/remediations/${plan2Id}/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actor: 'bob_sre' }),
    });
    assert.equal(execRejected.status, 409);
  } finally {
    pool.query = originalQuery;
    remediationService.apiKey = originalApiKey;
    remediationService.fetchImpl = originalFetch;
    monitoringEngine.fetchImpl = originalEngineFetch;
    server.close();
  }
});
