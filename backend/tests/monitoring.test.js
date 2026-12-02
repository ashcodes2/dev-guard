import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { pool } from '../src/config/database.js';
import { MonitoringEngine } from '../src/services/monitoringEngine.js';
import app from '../src/app.js';

const PROJECT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const SERVICE_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

function createMonitoringPoolStub(serviceUrl) {
  const service = {
    id: SERVICE_ID,
    project_id: PROJECT_ID,
    project_name: 'Mock Core',
    name: 'Mock Payments API',
    service_type: 'http_api',
    endpoint_url: serviceUrl,
    check_interval_sec: 15,
    status: 'active',
    consecutive_failures: 0,
    last_checked_at: null,
  };
  const checks = [];
  const incidents = [];

  return {
    checks,
    incidents,
    service,
    async query(sql, params = []) {
      const normalized = sql.replace(/\s+/g, ' ').trim();

      if (normalized.includes('FROM monitored_services') && normalized.includes('WHERE id = $1')) {
        return { rows: params[0] === service.id ? [{ ...service }] : [], rowCount: params[0] === service.id ? 1 : 0 };
      }

      if (normalized.includes('FROM monitored_services') && normalized.includes('last_checked_at IS NULL')) {
        return { rows: [{ ...service }], rowCount: 1 };
      }

      if (normalized.startsWith('INSERT INTO monitoring_checks')) {
        const [service_id, status_code, response_time_ms, is_up, error_message] = params;
        const row = {
          id: `chk-${checks.length + 1}`,
          service_id,
          status_code,
          response_time_ms,
          is_up,
          error_message,
          checked_at: new Date().toISOString(),
        };
        checks.unshift(row);
        return { rows: [row], rowCount: 1 };
      }

      if (normalized.startsWith('UPDATE monitored_services SET status =')) {
        const [status, consecutive_failures] = params;
        service.status = status;
        service.consecutive_failures = consecutive_failures;
        service.last_checked_at = new Date().toISOString();
        return { rows: [{ ...service }], rowCount: 1 };
      }

      if (normalized.includes('FROM incidents') && normalized.includes("status = 'open'") && normalized.includes('WHERE service_id = $1')) {
        const open = incidents.find((i) => i.service_id === params[0] && i.status === 'open');
        return { rows: open ? [open] : [], rowCount: open ? 1 : 0 };
      }

      if (normalized.startsWith('INSERT INTO incidents')) {
        const [project_id, service_id, title, severity, summary, failure_count] = params;
        const row = {
          id: `inc-${incidents.length + 1}`,
          project_id,
          project_name: 'Mock Core',
          service_id,
          service_name: service.name,
          title,
          severity,
          status: 'open',
          summary,
          failure_count,
          source: 'monitoring_engine',
          detected_at: new Date().toISOString(),
          resolved_at: null,
        };
        incidents.unshift(row);
        return { rows: [row], rowCount: 1 };
      }

      if (normalized.startsWith('UPDATE incidents SET failure_count =')) {
        const [failure_count, summary, id] = params;
        const inc = incidents.find((i) => i.id === id);
        if (inc) {
          inc.failure_count = failure_count;
          inc.summary = summary;
        }
        return { rows: inc ? [inc] : [], rowCount: inc ? 1 : 0 };
      }

      if (normalized.startsWith("UPDATE incidents SET status = 'resolved'")) {
        const resolved = [];
        for (const inc of incidents) {
          if (inc.service_id === params[0] && inc.status === 'open') {
            inc.status = 'resolved';
            inc.resolved_at = new Date().toISOString();
            resolved.push(inc);
          }
        }
        return { rows: resolved, rowCount: resolved.length };
      }

      if (normalized.includes('COUNT(mc.id)::int AS total_checks')) {
        const total = checks.length;
        const ok = checks.filter((c) => c.is_up).length;
        return {
          rows: [
            {
              ...service,
              total_checks: total,
              successful_checks: ok,
              failed_checks: total - ok,
              avg_response_time_ms: total > 0 ? checks[0].response_time_ms : 0,
              last_status_code: checks[0]?.status_code ?? null,
              last_is_up: checks[0]?.is_up ?? null,
            },
          ],
          rowCount: 1,
        };
      }

      if (normalized.includes('FROM monitoring_checks mc')) {
        return { rows: checks, rowCount: checks.length };
      }

      if (normalized.includes('FROM incidents i')) {
        const open = incidents.filter((i) => i.status === 'open');
        return { rows: open, rowCount: open.length };
      }

      return { rows: [], rowCount: 0 };
    },
  };
}

test('MonitoringEngine detects repeated failures, creates incident, recovers, and serves API overview', async () => {
  let mockHealthy = true;
  const mockServer = http.createServer((_req, res) => {
    if (mockHealthy) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    } else {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false }));
    }
  });

  await new Promise((resolve) => mockServer.listen(0, '127.0.0.1', resolve));
  const { port: mockPort } = mockServer.address();
  const mockUrl = `http://127.0.0.1:${mockPort}/health`;

  const originalQuery = pool.query.bind(pool);
  const stub = createMonitoringPoolStub(mockUrl);
  pool.query = stub.query.bind(stub);

  const engine = new MonitoringEngine({
    failureThreshold: 2,
    requestTimeoutMs: 2000,
  });

  const apiServer = app.listen(0);
  const { port: apiPort } = apiServer.address();
  const apiBase = `http://127.0.0.1:${apiPort}`;

  try {
    // 1. Healthy check
    const first = await engine.runDueChecks();
    assert.equal(first.length, 1);
    assert.equal(stub.checks[0].is_up, true);
    assert.equal(stub.checks[0].status_code, 200);
    assert.equal(stub.incidents.length, 0);

    // 2. Simulate 2 consecutive 503 failures -> triggers incident at threshold=2
    mockHealthy = false;
    await engine.runDueChecks();
    assert.equal(stub.service.consecutive_failures, 1);
    assert.equal(stub.incidents.length, 0);

    await engine.runDueChecks();
    assert.equal(stub.service.consecutive_failures, 2);
    assert.equal(stub.service.status, 'degraded');
    assert.equal(stub.incidents.length, 1);
    assert.equal(stub.incidents[0].status, 'open');

    // 3. Verify API overview reflects degraded service + open incident
    const overviewRes = await fetch(`${apiBase}/api/monitoring/overview`);
    assert.equal(overviewRes.status, 200);
    const overviewJson = await overviewRes.json();
    assert.equal(overviewJson.data.summary.degradedServices, 1);
    assert.equal(overviewJson.data.summary.openIncidents, 1);
    assert.equal(overviewJson.data.recentChecks.length, 3);

    // 4. Service recovers -> 200 OK resolves open incident automatically
    mockHealthy = true;
    await engine.runDueChecks();
    assert.equal(stub.service.status, 'active');
    assert.equal(stub.service.consecutive_failures, 0);
    assert.equal(stub.incidents[0].status, 'resolved');
  } finally {
    pool.query = originalQuery;
    mockServer.close();
    apiServer.close();
  }
});
