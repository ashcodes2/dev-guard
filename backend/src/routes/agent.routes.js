import { Router } from 'express';
import { isDatabaseUnavailableError } from '../config/database.js';
import { AgentModel } from '../models/agent.model.js';
import { InvestigationModel } from '../models/investigation.model.js';
import { RemediationModel } from '../models/remediation.model.js';
import { agentOrchestrator } from '../services/agentOrchestrator.js';
import { isValidUuid } from '../utils/validators.js';

const router = Router();

function handleDbError(error, res, next) {
  if (isDatabaseUnavailableError(error)) {
    return res.status(503).json({
      error: 'DatabaseUnavailable',
      message: 'PostgreSQL is not reachable, credentials are invalid, or schema has not been initialized yet.',
    });
  }
  return next(error);
}

router.get('/runs', async (_req, res, next) => {
  try {
    const runs = await AgentModel.findAll();
    return res.status(200).json({ data: runs, count: runs.length });
  } catch (error) {
    return handleDbError(error, res, next);
  }
});

router.get('/runs/:id', async (req, res, next) => {
  if (!isValidUuid(req.params.id)) {
    return res.status(400).json({ error: 'ValidationError', message: 'Invalid agent run ID format.' });
  }

  try {
    const run = await AgentModel.findById(req.params.id);
    if (!run) {
      return res.status(404).json({ error: 'NotFound', message: 'Agent run not found.' });
    }

    const [steps, investigation, remediationPlan, auditLogs, verifications] = await Promise.all([
      AgentModel.getSteps(run.id),
      run.investigation_id ? InvestigationModel.findById(run.investigation_id) : null,
      run.remediation_plan_id ? RemediationModel.findById(run.remediation_plan_id) : null,
      run.remediation_plan_id ? RemediationModel.getAuditLogs(run.remediation_plan_id) : [],
      run.remediation_plan_id ? RemediationModel.findVerifications({ planId: run.remediation_plan_id }) : [],
    ]);

    return res.status(200).json({
      data: {
        ...run,
        steps,
        investigation,
        remediationPlan,
        auditLogs,
        verifications,
      },
    });
  } catch (error) {
    return handleDbError(error, res, next);
  }
});

router.post('/runs/start/:incidentId', async (req, res, next) => {
  if (!isValidUuid(req.params.incidentId)) {
    return res.status(400).json({ error: 'ValidationError', message: 'Invalid incident ID format.' });
  }

  const model = typeof req.body?.model === 'string' ? req.body.model.trim() : undefined;
  const maxRetries = Number.isInteger(req.body?.maxRetries) ? req.body.maxRetries : undefined;

  try {
    const run = await agentOrchestrator.startWorkflow(req.params.incidentId, { model, maxRetries });
    return res.status(201).json({ data: run });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        error: error.statusCode === 409 ? 'ConflictError' : 'AgentWorkflowError',
        message: error.message,
        run: error.run || undefined,
      });
    }
    return handleDbError(error, res, next);
  }
});

router.post('/runs/:id/resume', async (req, res, next) => {
  if (!isValidUuid(req.params.id)) {
    return res.status(400).json({ error: 'ValidationError', message: 'Invalid agent run ID format.' });
  }
  const actor = typeof req.body?.actor === 'string' && req.body.actor.trim()
    ? req.body.actor.trim()
    : 'sre_operator';

  try {
    const result = await agentOrchestrator.resumeAfterApproval(req.params.id, actor, { approveNow: false });
    return res.status(200).json({ data: result.run, verification: result.verification });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        error: error.statusCode === 409 ? 'SafeguardBlocked' : 'AgentWorkflowError',
        message: error.message,
      });
    }
    return handleDbError(error, res, next);
  }
});

router.post('/runs/:id/approve-and-execute', async (req, res, next) => {
  if (!isValidUuid(req.params.id)) {
    return res.status(400).json({ error: 'ValidationError', message: 'Invalid agent run ID format.' });
  }
  const actor = typeof req.body?.actor === 'string' && req.body.actor.trim()
    ? req.body.actor.trim()
    : 'sre_operator';

  try {
    const result = await agentOrchestrator.resumeAfterApproval(req.params.id, actor, { approveNow: true });
    return res.status(200).json({ data: result.run, verification: result.verification });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        error: error.statusCode === 409 ? 'SafeguardBlocked' : 'AgentWorkflowError',
        message: error.message,
      });
    }
    return handleDbError(error, res, next);
  }
});

export default router;
