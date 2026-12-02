import { Router } from 'express';
import { isDatabaseUnavailableError } from '../config/database.js';
import { ProjectModel } from '../models/project.model.js';
import { ServiceModel } from '../models/service.model.js';
import { isValidUuid, validateServicePayload } from '../utils/validators.js';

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
  const { projectId, status } = req.query;
  if (projectId && !isValidUuid(projectId)) {
    return res.status(400).json({ error: 'ValidationError', message: 'Invalid projectId query parameter.' });
  }
  try {
    const services = await ServiceModel.findAll({ projectId, status });
    return res.status(200).json({ data: services, count: services.length });
  } catch (error) {
    return handleDbError(error, res, next);
  }
});

router.get('/:id', async (req, res, next) => {
  if (!isValidUuid(req.params.id)) {
    return res.status(400).json({ error: 'ValidationError', message: 'Invalid service ID format.' });
  }
  try {
    const service = await ServiceModel.findById(req.params.id);
    if (!service) {
      return res.status(404).json({ error: 'NotFound', message: 'Service not found.' });
    }
    return res.status(200).json({ data: service });
  } catch (error) {
    return handleDbError(error, res, next);
  }
});

router.post('/', async (req, res, next) => {
  const { projectId } = req.body ?? {};
  if (!isValidUuid(projectId)) {
    return res.status(400).json({ error: 'ValidationError', message: 'Valid projectId is required.' });
  }
  const { valid, errors, data } = validateServicePayload(req.body ?? {}, { partial: false });
  if (!valid) {
    return res.status(400).json({ error: 'ValidationError', message: errors[0], details: errors });
  }
  try {
    const project = await ProjectModel.findById(projectId);
    if (!project) {
      return res.status(404).json({ error: 'NotFound', message: 'Parent project not found.' });
    }
    const created = await ServiceModel.create({ ...data, projectId });
    return res.status(201).json({ data: created });
  } catch (error) {
    return handleDbError(error, res, next);
  }
});

async function updateServiceHandler(req, res, next) {
  if (!isValidUuid(req.params.id)) {
    return res.status(400).json({ error: 'ValidationError', message: 'Invalid service ID format.' });
  }
  const { valid, errors, data } = validateServicePayload(req.body ?? {}, { partial: true });
  if (!valid) {
    return res.status(400).json({ error: 'ValidationError', message: errors[0], details: errors });
  }
  try {
    const updated = await ServiceModel.update(req.params.id, data);
    if (!updated) {
      return res.status(404).json({ error: 'NotFound', message: 'Service not found.' });
    }
    return res.status(200).json({ data: updated });
  } catch (error) {
    return handleDbError(error, res, next);
  }
}

router.put('/:id', updateServiceHandler);
router.patch('/:id', updateServiceHandler);

router.delete('/:id', async (req, res, next) => {
  if (!isValidUuid(req.params.id)) {
    return res.status(400).json({ error: 'ValidationError', message: 'Invalid service ID format.' });
  }
  try {
    const deleted = await ServiceModel.remove(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'NotFound', message: 'Service not found.' });
    }
    return res.status(200).json({ data: deleted });
  } catch (error) {
    return handleDbError(error, res, next);
  }
});

export default router;
