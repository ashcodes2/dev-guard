import { pool } from '../config/database.js';

export const RemediationModel = {
  async findAll({ status } = {}) {
    const values = [];
    let whereClause = '';
    if (status && status !== 'all') {
      values.push(status);
      whereClause = `WHERE rp.status = $${values.length}`;
    }

    const result = await pool.query(
      `SELECT rp.*,
              i.title AS incident_title,
              ms.name AS service_name,
              p.name AS project_name
       FROM remediation_plans rp
       JOIN incidents i ON i.id = rp.incident_id
       LEFT JOIN monitored_services ms ON ms.id = rp.service_id
       LEFT JOIN projects p ON p.id = i.project_id
       ${whereClause}
       ORDER BY rp.created_at DESC`,
      values
    );
    return result.rows;
  },

  async findById(id) {
    const result = await pool.query(
      `SELECT rp.*,
              i.title AS incident_title,
              ms.name AS service_name,
              p.name AS project_name
       FROM remediation_plans rp
       JOIN incidents i ON i.id = rp.incident_id
       LEFT JOIN monitored_services ms ON ms.id = rp.service_id
       LEFT JOIN projects p ON p.id = i.project_id
       WHERE rp.id = $1`,
      [id]
    );
    return result.rows[0] || null;
  },

  async create({
    investigationId,
    incidentId,
    serviceId = null,
    title,
    summary,
    actionType = 'manual_runbook',
    riskLevel = 'low',
    steps = [],
    model,
  }) {
    const result = await pool.query(
      `INSERT INTO remediation_plans (
         investigation_id, incident_id, service_id, title, summary,
         action_type, risk_level, requires_approval, status, steps, model
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, true, 'pending_approval', $8::jsonb, $9)
       RETURNING *`,
      [
        investigationId,
        incidentId,
        serviceId,
        title,
        summary,
        actionType,
        riskLevel,
        JSON.stringify(steps),
        model,
      ]
    );
    return result.rows[0];
  },

  async approve(id, actor) {
    const result = await pool.query(
      `UPDATE remediation_plans
       SET status = 'approved',
           approved_by = $1,
           approved_at = NOW(),
           updated_at = NOW()
       WHERE id = $2 AND status = 'pending_approval'
       RETURNING *`,
      [actor, id]
    );
    return result.rows[0] || null;
  },

  async reject(id, actor, reason = '') {
    const result = await pool.query(
      `UPDATE remediation_plans
       SET status = 'rejected',
           rejected_by = $1,
           rejected_at = NOW(),
           rejection_reason = $2,
           updated_at = NOW()
       WHERE id = $3 AND status = 'pending_approval'
       RETURNING *`,
      [actor, reason, id]
    );
    return result.rows[0] || null;
  },

  async updateExecutionState(id, { status, executionOutput = null, executed = false }) {
    const result = await pool.query(
      `UPDATE remediation_plans
       SET status = $1,
           execution_output = COALESCE($2, execution_output),
           executed_at = CASE WHEN $3 THEN NOW() ELSE executed_at END,
           updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [status, executionOutput, executed, id]
    );
    return result.rows[0] || null;
  },

  async addAuditLog({ planId, eventType, actor = 'system', details }) {
    const result = await pool.query(
      `INSERT INTO remediation_audit_logs (plan_id, event_type, actor, details)
       VALUES ($1, $2, $3, $4)
       RETURNING id, plan_id, event_type, actor, details, created_at`,
      [planId, eventType, actor, details]
    );
    return result.rows[0];
  },

  async getAuditLogs(planId) {
    const result = await pool.query(
      `SELECT id, plan_id, event_type, actor, details, created_at
       FROM remediation_audit_logs
       WHERE plan_id = $1
       ORDER BY created_at DESC`,
      [planId]
    );
    return result.rows;
  },

  async createVerification({
    planId,
    serviceId = null,
    beforeStatus,
    beforeFailures = 0,
    beforeStatusCode = null,
    beforeResponseTimeMs = null,
    afterStatus,
    afterFailures = 0,
    afterStatusCode = null,
    afterResponseTimeMs = null,
    recovered,
    verificationStatus,
    rollbackRecommendation = null,
    aiUsed = false,
  }) {
    const result = await pool.query(
      `INSERT INTO remediation_verifications (
         plan_id, service_id,
         before_status, before_failures, before_status_code, before_response_time_ms,
         after_status, after_failures, after_status_code, after_response_time_ms,
         recovered, verification_status, rollback_recommendation, ai_used
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       RETURNING *`,
      [
        planId,
        serviceId,
        beforeStatus,
        beforeFailures,
        beforeStatusCode,
        beforeResponseTimeMs,
        afterStatus,
        afterFailures,
        afterStatusCode,
        afterResponseTimeMs,
        recovered,
        verificationStatus,
        rollbackRecommendation,
        aiUsed,
      ]
    );
    return result.rows[0];
  },

  async findVerifications({ planId, limit = 30 } = {}) {
    const values = [];
    let whereClause = '';
    if (planId) {
      values.push(planId);
      whereClause = `WHERE rv.plan_id = $${values.length}`;
    }
    values.push(limit);

    const result = await pool.query(
      `SELECT rv.*,
              rp.title AS plan_title,
              rp.action_type,
              rp.status AS plan_status,
              rp.execution_output,
              ms.name AS service_name,
              ms.endpoint_url
       FROM remediation_verifications rv
       JOIN remediation_plans rp ON rp.id = rv.plan_id
       LEFT JOIN monitored_services ms ON ms.id = rv.service_id
       ${whereClause}
       ORDER BY rv.verified_at DESC
       LIMIT $${values.length}`,
      values
    );
    return result.rows;
  },
};
