import { pool } from '../config/database.js';

export const MonitoringModel = {
  async recordCheck({ serviceId, statusCode, responseTimeMs, isUp, errorMessage = null }) {
    const result = await pool.query(
      `INSERT INTO monitoring_checks (service_id, status_code, response_time_ms, is_up, error_message)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, service_id, status_code, response_time_ms, is_up, error_message, checked_at`,
      [serviceId, statusCode, responseTimeMs, isUp, errorMessage]
    );
    return result.rows[0];
  },

  async findDueServices() {
    const result = await pool.query(
      `SELECT id, project_id, name, service_type, endpoint_url, check_interval_sec, status,
              consecutive_failures, last_checked_at
       FROM monitored_services
       WHERE status != 'paused'
         AND (
           last_checked_at IS NULL
           OR EXTRACT(EPOCH FROM (NOW() - last_checked_at)) >= check_interval_sec
         )
       ORDER BY last_checked_at ASC NULLS FIRST`
    );
    return result.rows;
  },

  async updateServiceCheckState(serviceId, { status, consecutiveFailures }) {
    const result = await pool.query(
      `UPDATE monitored_services
       SET status = $1,
           consecutive_failures = $2,
           last_checked_at = NOW(),
           updated_at = NOW()
       WHERE id = $3
       RETURNING id, project_id, name, status, consecutive_failures, last_checked_at`,
      [status, consecutiveFailures, serviceId]
    );
    return result.rows[0] || null;
  },

  async getRecentChecks({ serviceId, limit = 50 } = {}) {
    const values = [];
    let whereClause = '';
    if (serviceId) {
      values.push(serviceId);
      whereClause = `WHERE mc.service_id = $${values.length}`;
    }
    values.push(limit);

    const result = await pool.query(
      `SELECT mc.id,
              mc.service_id,
              ms.name AS service_name,
              ms.endpoint_url,
              p.name AS project_name,
              mc.status_code,
              mc.response_time_ms,
              mc.is_up,
              mc.error_message,
              mc.checked_at
       FROM monitoring_checks mc
       JOIN monitored_services ms ON ms.id = mc.service_id
       JOIN projects p ON p.id = ms.project_id
       ${whereClause}
       ORDER BY mc.checked_at DESC
       LIMIT $${values.length}`,
      values
    );
    return result.rows;
  },

  async getServiceSummaries() {
    const result = await pool.query(
      `SELECT ms.id,
              ms.project_id,
              p.name AS project_name,
              ms.name,
              ms.service_type,
              ms.endpoint_url,
              ms.check_interval_sec,
              ms.status,
              ms.consecutive_failures,
              ms.last_checked_at,
              COUNT(mc.id)::int AS total_checks,
              COUNT(mc.id) FILTER (WHERE mc.is_up = true)::int AS successful_checks,
              COUNT(mc.id) FILTER (WHERE mc.is_up = false)::int AS failed_checks,
              COALESCE(ROUND(AVG(mc.response_time_ms))::int, 0) AS avg_response_time_ms,
              (
                SELECT mc2.status_code
                FROM monitoring_checks mc2
                WHERE mc2.service_id = ms.id
                ORDER BY mc2.checked_at DESC
                LIMIT 1
              ) AS last_status_code,
              (
                SELECT mc2.is_up
                FROM monitoring_checks mc2
                WHERE mc2.service_id = ms.id
                ORDER BY mc2.checked_at DESC
                LIMIT 1
              ) AS last_is_up
       FROM monitored_services ms
       JOIN projects p ON p.id = ms.project_id
       LEFT JOIN monitoring_checks mc ON mc.service_id = ms.id
       GROUP BY ms.id, p.name
       ORDER BY ms.created_at DESC`
    );

    return result.rows.map((row) => ({
      ...row,
      uptime_percent:
        row.total_checks > 0
          ? Number(((row.successful_checks / row.total_checks) * 100).toFixed(2))
          : null,
    }));
  },
};
