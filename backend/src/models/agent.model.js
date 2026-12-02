import { pool } from '../config/database.js';

export const AgentModel = {
  async findAll() {
    const result = await pool.query(
      `SELECT ar.*,
              i.title AS incident_title,
              i.status AS incident_status,
              ms.name AS service_name,
              rp.title AS remediation_title,
              rp.status AS remediation_status,
              rp.action_type AS remediation_action_type,
              rp.approved_by
       FROM agent_runs ar
       JOIN incidents i ON i.id = ar.incident_id
       LEFT JOIN monitored_services ms ON ms.id = i.service_id
       LEFT JOIN remediation_plans rp ON rp.id = ar.remediation_plan_id
       ORDER BY ar.created_at DESC`
    );
    return result.rows;
  },

  async findById(id) {
    const result = await pool.query(
      `SELECT ar.*,
              i.title AS incident_title,
              i.status AS incident_status,
              ms.name AS service_name,
              rp.title AS remediation_title,
              rp.status AS remediation_status,
              rp.action_type AS remediation_action_type,
              rp.approved_by,
              rp.execution_output
       FROM agent_runs ar
       JOIN incidents i ON i.id = ar.incident_id
       LEFT JOIN monitored_services ms ON ms.id = i.service_id
       LEFT JOIN remediation_plans rp ON rp.id = ar.remediation_plan_id
       WHERE ar.id = $1`,
      [id]
    );
    return result.rows[0] || null;
  },

  async findActiveByIncident(incidentId) {
    const result = await pool.query(
      `SELECT id, incident_id, status, current_step, created_at
       FROM agent_runs
       WHERE incident_id = $1
         AND status IN ('planning', 'running', 'awaiting_approval')
       ORDER BY created_at DESC
       LIMIT 1`,
      [incidentId]
    );
    return result.rows[0] || null;
  },

  async create({ incidentId, maxRetries = 2, taskPlan = [], idempotencyKey = null }) {
    const result = await pool.query(
      `INSERT INTO agent_runs (
         incident_id, status, current_step, max_retries, retry_count, task_plan, idempotency_key
       )
       VALUES ($1, 'planning', 'plan_tasks', $2, 0, $3::jsonb, $4)
       RETURNING *`,
      [incidentId, maxRetries, JSON.stringify(taskPlan), idempotencyKey]
    );
    return result.rows[0];
  },

  async updateRun(id, fields) {
    const map = {
      investigationId: { col: 'investigation_id', json: false },
      remediationPlanId: { col: 'remediation_plan_id', json: false },
      status: { col: 'status', json: false },
      currentStep: { col: 'current_step', json: false },
      retryCount: { col: 'retry_count', json: false },
      taskPlan: { col: 'task_plan', json: true },
      reasoningSummary: { col: 'reasoning_summary', json: false },
      errorMessage: { col: 'error_message', json: false },
    };

    const sets = [];
    const values = [];

    for (const [key, cfg] of Object.entries(map)) {
      if (fields[key] !== undefined) {
        values.push(cfg.json ? JSON.stringify(fields[key]) : fields[key]);
        sets.push(`${cfg.col} = $${values.length}${cfg.json ? '::jsonb' : ''}`);
      }
    }

    if (sets.length === 0) return this.findById(id);

    values.push(id);
    sets.push('updated_at = NOW()');

    const result = await pool.query(
      `UPDATE agent_runs
       SET ${sets.join(', ')}
       WHERE id = $${values.length}
       RETURNING *`,
      values
    );
    return result.rows[0] || null;
  },

  async addStep({
    runId,
    stepOrder,
    stepName,
    status = 'completed',
    attempt = 1,
    reasoningSummary = null,
    outputSummary = null,
    errorMessage = null,
  }) {
    const result = await pool.query(
      `INSERT INTO agent_run_steps (
         run_id, step_order, step_name, status, attempt, reasoning_summary, output_summary, error_message, completed_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
       RETURNING *`,
      [runId, stepOrder, stepName, status, attempt, reasoningSummary, outputSummary, errorMessage]
    );
    return result.rows[0];
  },

  async getSteps(runId) {
    const result = await pool.query(
      `SELECT id, run_id, step_order, step_name, status, attempt, reasoning_summary, output_summary, error_message, started_at, completed_at
       FROM agent_run_steps
       WHERE run_id = $1
       ORDER BY step_order ASC, attempt ASC, started_at ASC`,
      [runId]
    );
    return result.rows;
  },
};
