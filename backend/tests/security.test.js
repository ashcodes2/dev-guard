import test from 'node:test';
import assert from 'node:assert/strict';
import { env } from '../src/config/env.js';
import { pool } from '../src/config/database.js';
import { createRateLimiter } from '../src/middleware/rateLimiter.js';
import app from '../src/app.js';
import express from 'express';

test('Security controls enforce API key auth, SSRF blocking, UUID validation, and rate limiting', async () => {
  const originalAuthRequired = env.security.authRequired;
  const originalApiKey = env.security.apiKey;
  const originalQuery = pool.query.bind(pool);

  env.security.authRequired = true;
  env.security.apiKey = 'devguard-test-secret-key';

  pool.query = async () => ({ rows: [], rowCount: 0 });

  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Health endpoint remains accessible without auth for container healthchecks
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);

    // 2. Protected route rejects missing or wrong API key with 401
    const unauthRes = await fetch(`${baseUrl}/api/projects`);
    assert.equal(unauthRes.status, 401);

    const wrongKeyRes = await fetch(`${baseUrl}/api/projects`, {
      headers: { 'x-api-key': 'wrong-key' },
    });
    assert.equal(wrongKeyRes.status, 401);

    // 3. Valid Bearer token grants access
    const authRes = await fetch(`${baseUrl}/api/projects`, {
      headers: { Authorization: 'Bearer devguard-test-secret-key' },
    });
    assert.equal(authRes.status, 200);

    // 4. SSRF metadata address is rejected with 400
    const ssrfRes = await fetch(`${baseUrl}/api/services`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': 'devguard-test-secret-key',
      },
      body: JSON.stringify({
        projectId: '11111111-1111-4111-8111-111111111111',
        name: 'Metadata Probe',
        endpointUrl: 'http://169.254.169.254/latest/meta-data',
      }),
    });
    assert.equal(ssrfRes.status, 400);

    // 5. SQL injection style UUID param is rejected with 400 before hitting DB
    const sqliRes = await fetch(`${baseUrl}/api/projects/' OR '1'='1`, {
      headers: { 'x-api-key': 'devguard-test-secret-key' },
    });
    assert.equal(sqliRes.status, 400);
  } finally {
    env.security.authRequired = originalAuthRequired;
    env.security.apiKey = originalApiKey;
    pool.query = originalQuery;
    server.close();
  }

  // 6. Rate limiter enforces 429 TooManyRequests
  const limitedApp = express();
  limitedApp.use(createRateLimiter({ windowMs: 10000, max: 2, keyPrefix: 'test' }));
  limitedApp.get('/ping', (_req, res) => res.json({ ok: true }));
  const limitedServer = limitedApp.listen(0);
  const { port: limitedPort } = limitedServer.address();

  try {
    const r1 = await fetch(`http://127.0.0.1:${limitedPort}/ping`);
    const r2 = await fetch(`http://127.0.0.1:${limitedPort}/ping`);
    const r3 = await fetch(`http://127.0.0.1:${limitedPort}/ping`);
    assert.equal(r1.status, 200);
    assert.equal(r2.status, 200);
    assert.equal(r3.status, 429);
    assert.ok(r3.headers.get('retry-after'));
  } finally {
    limitedServer.close();
  }
});
