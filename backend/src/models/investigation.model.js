import { pool } from '../config/database.js';

export const InvestigationModel = {
  async findAll({ incidentId } = {}) {
    const values = [];
    let whereClause = '';

    if (incidentId) {
      values.push(incidentId);
      whereClause = `WHERE ai.incident_id = $${values.length}`;
    }

    const result = await pool.query(
      `SELECT ai.id,
              ai.incident_id,
              i.title AS incident_title,
              i.status AS incident_status,
              p.name AS project_name,
              ms.name AS service_name,
              ai.model,
              ai.status,
              ai.root_cause,
              ai.severity,
              ai.impact,
              ai.recommended_steps,
              ai.error_message,
              ai.created_at
       FROM ai_investigations ai
       JOIN incidents i ON i.id = ai.incident_id
       LEFT JOIN projects p ON p.id = i.project_id
       LEFT JOIN monitored_services ms ON ms.id = i.service_id
       ${whereClause}
       ORDER BY ai.created_at DESC`,
      values
    );

    return result.rows;
  },

  async findById(id) {
    const result = await pool.query(
      `SELECT ai.id,
              ai.incident_id,
              i.title AS incident_title,
              i.status AS incident_status,
              p.name AS project_name,
              ms.name AS service_name,
              ai.model,
              ai.status,
              ai.root_cause,
              ai.severity,
              ai.impact,
              ai.recommended_steps,
              ai.raw_context,
              ai.error_message,
              ai.created_at
       FROM ai_investigations ai
       JOIN incidents i ON i.id = ai.incident_id
       LEFT JOIN projects p ON p.id = i.project_id
       LEFT JOIN monitored_services ms ON ms.id = i.service_id
       WHERE ai.id = $1`,
      [id]
    );
    return result.rows[0] || null;
  },

  async create({
    incidentId,
    model,
    status = 'completed',
    rootCause,
    severity,
    impact,
    recommendedSteps = [],
    rawContext = null,
    errorMessage = null,
  }) {
    const result = await pool.query(
      `INSERT INTO ai_investigations (
         incident_id, model, status, root_cause, severity, impact, recommended_steps, raw_context, error_message
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9)
       RETURNING id, incident_id, model, status, root_cause, severity, impact, recommended_steps, error_message, created_at`,
      [
        incidentId,
        model,
        status,
        rootCause,
        severity,
        impact,
        JSON.stringify(recommendedSteps),
        rawContext ? JSON.stringify(rawContext) : null,
        errorMessage,
      ]
    );
    return result.rows[0];
  },
};
