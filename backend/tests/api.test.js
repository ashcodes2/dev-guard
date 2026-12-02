import test from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../src/config/database.js';
import app from '../src/app.js';

const UUID_1 = '11111111-1111-4111-8111-111111111111';
const UUID_2 = '22222222-2222-4222-8222-222222222222';

function createInMemoryPoolStub() {
  const projects = [];
  const services = [];

  return async function stubQuery(sql, params = []) {
    const normalized = sql.replace(/\s+/g, ' ').trim();

    if (normalized.startsWith('SELECT 1 AS ok')) {
      return { rows: [{ ok: 1, server_time: new Date().toISOString() }], rowCount: 1 };
    }

    if (normalized.includes('FROM projects p LEFT JOIN monitored_services') && normalized.includes('WHERE p.id = $1')) {
      const found = projects.find((p) => p.id === params[0]);
      if (!found) return { rows: [], rowCount: 0 };
      const count = services.filter((s) => s.project_id === found.id).length;
      return { rows: [{ ...found, service_count: count }], rowCount: 1 };
    }

    if (normalized.includes('FROM projects p LEFT JOIN monitored_services')) {
      const rows = projects.map((p) => ({
        ...p,
        service_count: services.filter((s) => s.project_id === p.id).length,
      }));
      return { rows, rowCount: rows.length };
    }

    if (normalized.startsWith('INSERT INTO projects')) {
      const [name, slug, description, environment, owner_team, status] = params;
      if (projects.some((p) => p.slug === slug)) {
        const err = new Error('duplicate key value violates unique constraint');
        err.code = '23505';
        throw err;
      }
      const row = {
        id: UUID_1,
        name,
        slug,
        description,
        environment,
        owner_team,
        status,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        service_count: 0,
      };
      projects.push(row);
      return { rows: [row], rowCount: 1 };
    }

    if (normalized.startsWith('UPDATE projects')) {
      const id = params[params.length - 1];
      const idx = projects.findIndex((p) => p.id === id);
      if (idx === -1) return { rows: [], rowCount: 0 };
      projects[idx] = { ...projects[idx], name: params[0] ?? projects[idx].name, updated_at: new Date().toISOString() };
      return { rows: [projects[idx]], rowCount: 1 };
    }

    if (normalized.startsWith('DELETE FROM projects')) {
      const idx = projects.findIndex((p) => p.id === params[0]);
      if (idx === -1) return { rows: [], rowCount: 0 };
      const [removed] = projects.splice(idx, 1);
      return { rows: [{ id: removed.id, name: removed.name, slug: removed.slug }], rowCount: 1 };
    }

    if (normalized.includes('FROM monitored_services') && normalized.includes('WHERE id = $1')) {
      const found = services.find((s) => s.id === params[0]);
      return { rows: found ? [found] : [], rowCount: found ? 1 : 0 };
    }

    if (normalized.includes('FROM monitored_services')) {
      const filtered = params[0] ? services.filter((s) => s.project_id === params[0]) : services;
      return { rows: filtered, rowCount: filtered.length };
    }

    if (normalized.startsWith('INSERT INTO monitored_services')) {
      const [project_id, name, service_type, endpoint_url, check_interval_sec, status] = params;
      const row = {
        id: UUID_2,
        project_id,
        name,
        service_type,
        endpoint_url,
        check_interval_sec,
        status,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      services.push(row);
      return { rows: [row], rowCount: 1 };
    }

    if (normalized.startsWith('UPDATE monitored_services')) {
      const id = params[params.length - 1];
      const idx = services.findIndex((s) => s.id === id);
      if (idx === -1) return { rows: [], rowCount: 0 };
      services[idx] = { ...services[idx], status: params[0] ?? services[idx].status, updated_at: new Date().toISOString() };
      return { rows: [services[idx]], rowCount: 1 };
    }

    if (normalized.startsWith('DELETE FROM monitored_services')) {
      const idx = services.findIndex((s) => s.id === params[0]);
      if (idx === -1) return { rows: [], rowCount: 0 };
      const [removed] = services.splice(idx, 1);
      return { rows: [{ id: removed.id, project_id: removed.project_id, name: removed.name }], rowCount: 1 };
    }

    return { rows: [], rowCount: 0 };
  };
}

test('Projects and Monitored Services CRUD API flow', async () => {
  const originalQuery = pool.query.bind(pool);
  pool.query = createInMemoryPoolStub();

  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // Health check
    const healthRes = await fetch(`${baseUrl}/api/health/db`);
    assert.equal(healthRes.status, 200);

    // Validation error on missing fields
    const badCreate = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '' }),
    });
    assert.equal(badCreate.status, 400);

    // Create project
    const createProject = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Checkout Core',
        ownerTeam: 'Platform SRE',
        environment: 'production',
        description: 'Primary payment and checkout cluster',
      }),
    });
    assert.equal(createProject.status, 201);
    const createdProjectJson = await createProject.json();
    assert.equal(createdProjectJson.data.name, 'Checkout Core');
    assert.equal(createdProjectJson.data.slug, 'checkout-core');

    // List projects
    const listProjects = await fetch(`${baseUrl}/api/projects`);
    assert.equal(listProjects.status, 200);
    const listProjectsJson = await listProjects.json();
    assert.equal(listProjectsJson.count, 1);

    // Update project
    const updateProject = await fetch(`${baseUrl}/api/projects/${UUID_1}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Checkout Core V2' }),
    });
    assert.equal(updateProject.status, 200);

    // Create monitored service under project
    const createService = await fetch(`${baseUrl}/api/projects/${UUID_1}/services`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Payments API',
        serviceType: 'http_api',
        endpointUrl: 'https://api.internal.devguard.example/health',
        checkIntervalSec: 30,
      }),
    });
    assert.equal(createService.status, 201);
    const createdServiceJson = await createService.json();
    assert.equal(createdServiceJson.data.name, 'Payments API');

    // Invalid service URL returns 400
    const badService = await fetch(`${baseUrl}/api/projects/${UUID_1}/services`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Broken Service',
        endpointUrl: 'not-a-valid-url',
      }),
    });
    assert.equal(badService.status, 400);

    // List services for project
    const listServices = await fetch(`${baseUrl}/api/projects/${UUID_1}/services`);
    assert.equal(listServices.status, 200);
    const listServicesJson = await listServices.json();
    assert.equal(listServicesJson.count, 1);

    // Update service
    const updateService = await fetch(`${baseUrl}/api/services/${UUID_2}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'paused' }),
    });
    assert.equal(updateService.status, 200);

    // Delete service
    const deleteService = await fetch(`${baseUrl}/api/services/${UUID_2}`, { method: 'DELETE' });
    assert.equal(deleteService.status, 200);

    // Delete project
    const deleteProject = await fetch(`${baseUrl}/api/projects/${UUID_1}`, { method: 'DELETE' });
    assert.equal(deleteProject.status, 200);
  } finally {
    pool.query = originalQuery;
    server.close();
  }
});
