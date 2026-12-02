import { Router } from 'express';
import { isDatabaseUnavailableError } from '../config/database.js';
import { MonitoringModel } from '../models/monitoring.model.js';
import { ServiceModel } from '../models/service.model.js';
import { IncidentModel } from '../models/incident.model.js';
import { monitoringEngine } from '../services/monitoringEngine.js';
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

router.get('/overview', async (_req, res, next) => {
  try {
    const [services, recentChecks, openIncidents] = await Promise.all([
      MonitoringModel.getServiceSummaries(),
      MonitoringModel.getRecentChecks({ limit: 25 }),
      IncidentModel.findAll({ status: 'open' }),
    ]);

    const servicesWithChecks = services.filter((s) => s.total_checks > 0);
    const avgUptime =
      servicesWithChecks.length > 0
        ? Number(
            (
              servicesWithChecks.reduce((sum, s) => sum + (s.uptime_percent ?? 0), 0) /
              servicesWithChecks.length
            ).toFixed(2)
          )
        : null;

    const avgLatencyMs =
      servicesWithChecks.length > 0
        ? Math.round(
            servicesWithChecks.reduce((sum, s) => sum + (s.avg_response_time_ms || 0), 0) /
              servicesWithChecks.length
          )
        : 0;

    return res.status(200).json({
      data: {
        summary: {
          totalServices: services.length,
          activeServices: services.filter((s) => s.status === 'active').length,
          degradedServices: services.filter((s) => s.status === 'degraded').length,
          pausedServices: services.filter((s) => s.status === 'paused').length,
          openIncidents: openIncidents.length,
          avgUptimePercent: avgUptime,
          avgResponseTimeMs: avgLatencyMs,
        },
        services,
        recentChecks,
        openIncidents,
      },
    });
  } catch (error) {
    return handleDbError(error, res, next);
  }
});

router.get('/checks', async (req, res, next) => {
  const { serviceId, limit } = req.query;
  if (serviceId && !isValidUuid(serviceId)) {
    return res.status(400).json({ error: 'ValidationError', message: 'Invalid serviceId parameter.' });
  }
  const parsedLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 50, 1), 200);

  try {
    const checks = await MonitoringModel.getRecentChecks({ serviceId, limit: parsedLimit });
    return res.status(200).json({ data: checks, count: checks.length });
  } catch (error) {
    return handleDbError(error, res, next);
  }
});

router.post('/check/:serviceId', async (req, res, next) => {
  if (!isValidUuid(req.params.serviceId)) {
    return res.status(400).json({ error: 'ValidationError', message: 'Invalid service ID format.' });
  }

  try {
    const service = await ServiceModel.findById(req.params.serviceId);
    if (!service) {
      return res.status(404).json({ error: 'NotFound', message: 'Service not found.' });
    }
    const result = await monitoringEngine.checkService(service);
    return res.status(200).json({ data: result });
  } catch (error) {
    return handleDbError(error, res, next);
  }
});

export default router;
