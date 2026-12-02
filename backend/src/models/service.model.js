import { pool } from '../config/database.js';

const SERVICE_COLUMNS = `
  id,
  project_id,
  name,
  service_type,
  endpoint_url,
  check_interval_sec,
  status,
  consecutive_failures,
  last_checked_at,
  created_at,
  updated_at
`;

export const ServiceModel = {
  async findAll({ projectId, status } = {}) {
    const conditions = [];
    const values = [];

    if (projectId) {
      values.push(projectId);
      conditions.push(`project_id = $${values.length}`);
    }

    if (status && status !== 'all') {
      values.push(status);
      conditions.push(`status = $${values.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const result = await pool.query(
      `SELECT ${SERVICE_COLUMNS}
       FROM monitored_services
       ${whereClause}
       ORDER BY created_at DESC`,
      values
    );

    return result.rows;
  },

  async findById(id) {
    const result = await pool.query(
      `SELECT ${SERVICE_COLUMNS} FROM monitored_services WHERE id = $1`,
      [id]
    );
    return result.rows[0] || null;
  },

  async create({
    projectId,
    name,
    serviceType = 'http_api',
    endpointUrl,
    checkIntervalSec = 60,
    status = 'active',
  }) {
    const result = await pool.query(
      `INSERT INTO monitored_services (project_id, name, service_type, endpoint_url, check_interval_sec, status)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING ${SERVICE_COLUMNS}`,
      [projectId, name, serviceType, endpointUrl, checkIntervalSec, status]
    );
    return result.rows[0];
  },

  async update(id, fields) {
    const allowedMap = {
      name: 'name',
      serviceType: 'service_type',
      endpointUrl: 'endpoint_url',
      checkIntervalSec: 'check_interval_sec',
      status: 'status',
    };

    const sets = [];
    const values = [];

    for (const [key, column] of Object.entries(allowedMap)) {
      if (fields[key] !== undefined) {
        values.push(fields[key]);
        sets.push(`${column} = $${values.length}`);
      }
    }

    if (sets.length === 0) {
      return this.findById(id);
    }

    values.push(id);
    sets.push('updated_at = NOW()');

    const result = await pool.query(
      `UPDATE monitored_services
       SET ${sets.join(', ')}
       WHERE id = $${values.length}
       RETURNING ${SERVICE_COLUMNS}`,
      values
    );

    return result.rows[0] || null;
  },

  async remove(id) {
    const result = await pool.query(
      `DELETE FROM monitored_services WHERE id = $1 RETURNING id, project_id, name`,
      [id]
    );
    return result.rows[0] || null;
  },
};
