import { pool } from '../config/database.js';

export const IncidentModel = {
  async findAll({ status, severity, serviceId } = {}) {
    const conditions = [];
    const values = [];

    if (status && status !== 'all') {
      values.push(status);
      conditions.push(`i.status = $${values.length}`);
    }
    if (severity && severity !== 'all') {
      values.push(severity);
      conditions.push(`i.severity = $${values.length}`);
    }
    if (serviceId) {
      values.push(serviceId);
      conditions.push(`i.service_id = $${values.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const result = await pool.query(
      `SELECT i.id,
              i.project_id,
              p.name AS project_name,
              i.service_id,
              ms.name AS service_name,
              i.title,
              i.severity,
              i.status,
              i.summary,
              i.failure_count,
              i.source,
              i.detected_at,
              i.resolved_at
       FROM incidents i
       LEFT JOIN projects p ON p.id = i.project_id
       LEFT JOIN monitored_services ms ON ms.id = i.service_id
       ${whereClause}
       ORDER BY i.detected_at DESC`,
      values
    );

    return result.rows;
  },

  async findById(id) {
    const result = await pool.query(
      `SELECT i.id,
              i.project_id,
              p.name AS project_name,
              i.service_id,
              ms.name AS service_name,
              ms.service_type,
              ms.endpoint_url,
              ms.check_interval_sec,
              i.title,
              i.severity,
              i.status,
              i.summary,
              i.failure_count,
              i.source,
              i.detected_at,
              i.resolved_at
       FROM incidents i
       LEFT JOIN projects p ON p.id = i.project_id
       LEFT JOIN monitored_services ms ON ms.id = i.service_id
       WHERE i.id = $1`,
      [id]
    );
    return result.rows[0] || null;
  },

  async findOpenByService(serviceId) {
    const result = await pool.query(
      `SELECT id, project_id, service_id, title, severity, status, summary, failure_count, detected_at
       FROM incidents
       WHERE service_id = $1 AND status = 'open'
       ORDER BY detected_at DESC
       LIMIT 1`,
      [serviceId]
    );
    return result.rows[0] || null;
  },

  async create({ projectId, serviceId, title, severity = 'high', summary = '', failureCount = 1 }) {
    const result = await pool.query(
      `INSERT INTO incidents (project_id, service_id, title, severity, status, summary, failure_count, source)
       VALUES ($1, $2, $3, $4, 'open', $5, $6, 'monitoring_engine')
       RETURNING id, project_id, service_id, title, severity, status, summary, failure_count, source, detected_at, resolved_at`,
      [projectId, serviceId, title, severity, summary, failureCount]
    );
    return result.rows[0];
  },

  async incrementFailureCount(incidentId, failureCount, summary) {
    const result = await pool.query(
      `UPDATE incidents
       SET failure_count = $1,
           summary = COALESCE($2, summary)
       WHERE id = $3
       RETURNING id, project_id, service_id, title, severity, status, summary, failure_count, detected_at`,
      [failureCount, summary, incidentId]
    );
    return result.rows[0] || null;
  },

  async resolve(incidentId) {
    const result = await pool.query(
      `UPDATE incidents
       SET status = 'resolved',
           resolved_at = NOW()
       WHERE id = $1
       RETURNING id, project_id, service_id, title, severity, status, resolved_at`,
      [incidentId]
    );
    return result.rows[0] || null;
  },

  async resolveOpenByService(serviceId) {
    const result = await pool.query(
      `UPDATE incidents
       SET status = 'resolved',
           resolved_at = NOW()
       WHERE service_id = $1 AND status = 'open'
       RETURNING id, service_id, status, resolved_at`,
      [serviceId]
    );
    return result.rows;
  },
};
