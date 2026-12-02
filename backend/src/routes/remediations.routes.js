import { Router } from 'express';
import { isDatabaseUnavailableError } from '../config/database.js';
import { InvestigationModel } from '../models/investigation.model.js';
import { IncidentModel } from '../models/incident.model.js';
import { RemediationModel } from '../models/remediation.model.js';
import { remediationService } from '../services/remediationService.js';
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

router.get('/', async (req, res, next) => {
  try {
    const plans = await RemediationModel.findAll({ status: req.query.status });
    return res.status(200).json({ data: plans, count: plans.length });
  } catch (error) {
    return handleDbError(error, res, next);
  }
});

router.get('/verifications', async (req, res, next) => {
  const { planId } = req.query;
  if (planId && !isValidUuid(planId)) {
    return res.status(400).json({ error: 'ValidationError', message: 'Invalid planId parameter.' });
  }
  try {
    const verifications = await RemediationModel.findVerifications({ planId });
    return res.status(200).json({ data: verifications, count: verifications.length });
  } catch (error) {
    return handleDbError(error, res, next);
  }
});

router.get('/:id', async (req, res, next) => {
  if (!isValidUuid(req.params.id)) {
    return res.status(400).json({ error: 'ValidationError', message: 'Invalid remediation plan ID format.' });
  }
  try {
    const plan = await RemediationModel.findById(req.params.id);
    if (!plan) {
      return res.status(404).json({ error: 'NotFound', message: 'Remediation plan not found.' });
    }
    const [auditLogs, verifications] = await Promise.all([
      RemediationModel.getAuditLogs(plan.id),
      RemediationModel.findVerifications({ planId: plan.id }),
    ]);
    return res.status(200).json({ data: { ...plan, auditLogs, verifications } });
  } catch (error) {
    return handleDbError(error, res, next);
  }
});

router.post('/generate/:investigationId', async (req, res, next) => {
  if (!isValidUuid(req.params.investigationId)) {
    return res.status(400).json({ error: 'ValidationError', message: 'Invalid investigation ID format.' });
  }

  const requestedModel = typeof req.body?.model === 'string' ? req.body.model.trim() : undefined;

  try {
    const investigation = await InvestigationModel.findById(req.params.investigationId);
    if (!investigation) {
      return res.status(404).json({ error: 'NotFound', message: 'Investigation not found.' });
    }

    const incident = await IncidentModel.findById(investigation.incident_id);
    if (!incident) {
      return res.status(404).json({ error: 'NotFound', message: 'Related incident not found.' });
    }

    const generated = await remediationService.generatePlan({
      investigation,
      incident,
      model: requestedModel,
    });

    const created = await RemediationModel.create({
      investigationId: investigation.id,
      incidentId: incident.id,
      serviceId: incident.service_id,
      title: generated.title,
      summary: generated.summary,
      actionType: generated.actionType,
      riskLevel: generated.riskLevel,
      steps: generated.steps,
      model: generated.model,
    });

    await RemediationModel.addAuditLog({
      planId: created.id,
      eventType: 'generated',
      actor: 'nvidia_ai',
      details: `Generated remediation plan (${generated.actionType}, risk: ${generated.riskLevel}) using ${generated.model}.`,
    });

    return res.status(201).json({ data: created });
  } catch (error) {
    if (error.name === 'ConfigurationError') {
      return res.status(error.statusCode || 503).json({
        error: 'ConfigurationError',
        message: error.message,
      });
    }
    if (error.statusCode && error.statusCode < 500) {
      return res.status(error.statusCode).json({
        error: 'RemediationError',
        message: error.message,
      });
    }
    return handleDbError(error, res, next);
  }
});

router.post('/:id/approve', async (req, res, next) => {
  if (!isValidUuid(req.params.id)) {
    return res.status(400).json({ error: 'ValidationError', message: 'Invalid remediation plan ID format.' });
  }

  const actor = typeof req.body?.actor === 'string' && req.body.actor.trim()
    ? req.body.actor.trim()
    : 'sre_operator';

  try {
    const approved = await RemediationModel.approve(req.params.id, actor);
    if (!approved) {
      return res.status(409).json({
        error: 'ConflictError',
        message: 'Plan not found or no longer in pending_approval state.',
      });
    }

    await RemediationModel.addAuditLog({
      planId: approved.id,
      eventType: 'approved',
      actor,
      details: `Approved safe action "${approved.action_type}" for execution.`,
    });

    return res.status(200).json({ data: approved });
  } catch (error) {
    return handleDbError(error, res, next);
  }
});

router.post('/:id/reject', async (req, res, next) => {
  if (!isValidUuid(req.params.id)) {
    return res.status(400).json({ error: 'ValidationError', message: 'Invalid remediation plan ID format.' });
  }

  const actor = typeof req.body?.actor === 'string' && req.body.actor.trim()
    ? req.body.actor.trim()
    : 'sre_operator';
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

  try {
    const rejected = await RemediationModel.reject(req.params.id, actor, reason);
    if (!rejected) {
      return res.status(409).json({
        error: 'ConflictError',
        message: 'Plan not found or no longer in pending_approval state.',
      });
    }

    await RemediationModel.addAuditLog({
      planId: rejected.id,
      eventType: 'rejected',
      actor,
      details: reason ? `Rejected plan: ${reason}` : 'Rejected proposed remediation plan.',
    });

    return res.status(200).json({ data: rejected });
  } catch (error) {
    return handleDbError(error, res, next);
  }
});

router.post('/:id/execute', async (req, res, next) => {
  if (!isValidUuid(req.params.id)) {
    return res.status(400).json({ error: 'ValidationError', message: 'Invalid remediation plan ID format.' });
  }

  const actor = typeof req.body?.actor === 'string' && req.body.actor.trim()
    ? req.body.actor.trim()
    : 'sre_operator';

  try {
    const result = await remediationService.executePlan(req.params.id, actor);
    return res.status(200).json({
      data: result.plan,
      verification: result.verification,
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        error: error.statusCode === 409 ? 'SafeguardBlocked' : 'ExecutionError',
        message: error.message,
      });
    }
    return handleDbError(error, res, next);
  }
});

export default router;
