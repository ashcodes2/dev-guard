import { Router } from 'express';
import { isDatabaseUnavailableError } from '../config/database.js';
import { IncidentModel } from '../models/incident.model.js';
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
  const { status, severity, serviceId } = req.query;
  if (serviceId && !isValidUuid(serviceId)) {
    return res.status(400).json({ error: 'ValidationError', message: 'Invalid serviceId parameter.' });
  }

  try {
    const incidents = await IncidentModel.findAll({ status, severity, serviceId });
    return res.status(200).json({ data: incidents, count: incidents.length });
  } catch (error) {
    return handleDbError(error, res, next);
  }
});

router.patch('/:id/resolve', async (req, res, next) => {
  if (!isValidUuid(req.params.id)) {
    return res.status(400).json({ error: 'ValidationError', message: 'Invalid incident ID format.' });
  }
  try {
    const resolved = await IncidentModel.resolve(req.params.id);
    if (!resolved) {
      return res.status(404).json({ error: 'NotFound', message: 'Incident not found.' });
    }
    return res.status(200).json({ data: resolved });
  } catch (error) {
    return handleDbError(error, res, next);
  }
});

export default router;
