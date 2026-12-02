import { Router } from 'express';
import { isDatabaseUnavailableError } from '../config/database.js';
import { env } from '../config/env.js';
import { IncidentModel } from '../models/incident.model.js';
import { MonitoringModel } from '../models/monitoring.model.js';
import { InvestigationModel } from '../models/investigation.model.js';
import { aiInvestigationService } from '../services/aiInvestigationService.js';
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

router.get('/config/status', (_req, res) => {
  res.status(200).json({
    data: {
      configured: aiInvestigationService.isConfigured(),
      model: env.ai.model,
      provider: env.ai.provider,
    },
  });
});

router.get('/', async (req, res, next) => {
  const { incidentId } = req.query;
  if (incidentId && !isValidUuid(incidentId)) {
    return res.status(400).json({ error: 'ValidationError', message: 'Invalid incidentId parameter.' });
  }

  try {
    const investigations = await InvestigationModel.findAll({ incidentId });
    return res.status(200).json({ data: investigations, count: investigations.length });
  } catch (error) {
    return handleDbError(error, res, next);
  }
});

router.get('/:id', async (req, res, next) => {
  if (!isValidUuid(req.params.id)) {
    return res.status(400).json({ error: 'ValidationError', message: 'Invalid investigation ID format.' });
  }

  try {
    const investigation = await InvestigationModel.findById(req.params.id);
    if (!investigation) {
      return res.status(404).json({ error: 'NotFound', message: 'Investigation not found.' });
    }
    return res.status(200).json({ data: investigation });
  } catch (error) {
    return handleDbError(error, res, next);
  }
});

router.post('/analyze/:incidentId', async (req, res, next) => {
  if (!isValidUuid(req.params.incidentId)) {
    return res.status(400).json({ error: 'ValidationError', message: 'Invalid incident ID format.' });
  }

  const requestedModel = typeof req.body?.model === 'string' ? req.body.model.trim() : undefined;

  try {
    const incident = await IncidentModel.findById(req.params.incidentId);
    if (!incident) {
      return res.status(404).json({ error: 'NotFound', message: 'Incident not found.' });
    }

    const recentChecks = incident.service_id
      ? await MonitoringModel.getRecentChecks({ serviceId: incident.service_id, limit: 15 })
      : [];

    const findings = await aiInvestigationService.analyzeIncident({
      incident,
      service: incident.service_id
        ? {
            id: incident.service_id,
            name: incident.service_name,
            service_type: incident.service_type,
            endpoint_url: incident.endpoint_url,
            check_interval_sec: incident.check_interval_sec,
          }
        : null,
      recentChecks,
      model: requestedModel,
    });

    const saved = await InvestigationModel.create({
      incidentId: incident.id,
      model: findings.model,
      status: 'completed',
      rootCause: findings.rootCause,
      severity: findings.severity,
      impact: findings.impact,
      recommendedSteps: findings.recommendedSteps,
      rawContext: {
        incidentTitle: incident.title,
        failureCount: incident.failure_count,
        checksAnalyzed: recentChecks.length,
      },
    });

    return res.status(201).json({ data: saved });
  } catch (error) {
    if (error.name === 'ConfigurationError') {
      return res.status(error.statusCode || 503).json({
        error: 'ConfigurationError',
        message: error.message,
      });
    }
    if (error.statusCode && error.statusCode < 500) {
      return res.status(error.statusCode).json({
        error: 'InvestigationError',
        message: error.message,
      });
    }
    return handleDbError(error, res, next);
  }
});

export default router;
