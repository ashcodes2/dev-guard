import { Router } from 'express';
import { isDatabaseUnavailableError } from '../config/database.js';
import { ProjectModel } from '../models/project.model.js';
import { ServiceModel } from '../models/service.model.js';
import { isValidUuid, validateProjectPayload, validateServicePayload } from '../utils/validators.js';

const router = Router();

function handleDbError(error, res, next) {
  if (isDatabaseUnavailableError(error)) {
    return res.status(503).json({
      error: 'DatabaseUnavailable',
      message: 'PostgreSQL is not reachable, credentials are invalid, or schema has not been initialized yet.',
    });
  }
  if (error.code === '23505') {
    return res.status(409).json({
      error: 'ConflictError',
      message: 'A project with that slug already exists.',
    });
  }
  return next(error);
}

router.get('/', async (req, res, next) => {
  try {
    const { environment, search } = req.query;
    const projects = await ProjectModel.findAll({ environment, search });
    return res.status(200).json({ data: projects, count: projects.length });
  } catch (error) {
    return handleDbError(error, res, next);
  }
});

router.get('/:id', async (req, res, next) => {
  if (!isValidUuid(req.params.id)) {
    return res.status(400).json({ error: 'ValidationError', message: 'Invalid project ID format.' });
  }
  try {
    const project = await ProjectModel.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ error: 'NotFound', message: 'Project not found.' });
    }
    const services = await ServiceModel.findAll({ projectId: project.id });
    return res.status(200).json({ data: { ...project, services } });
  } catch (error) {
    return handleDbError(error, res, next);
  }
});

router.post('/', async (req, res, next) => {
  const { valid, errors, data } = validateProjectPayload(req.body ?? {}, { partial: false });
  if (!valid) {
    return res.status(400).json({ error: 'ValidationError', message: errors[0], details: errors });
  }
  try {
    const created = await ProjectModel.create(data);
    return res.status(201).json({ data: created });
  } catch (error) {
    return handleDbError(error, res, next);
  }
});

async function updateProjectHandler(req, res, next) {
  if (!isValidUuid(req.params.id)) {
    return res.status(400).json({ error: 'ValidationError', message: 'Invalid project ID format.' });
  }
  const { valid, errors, data } = validateProjectPayload(req.body ?? {}, { partial: true });
  if (!valid) {
    return res.status(400).json({ error: 'ValidationError', message: errors[0], details: errors });
  }
  try {
    const updated = await ProjectModel.update(req.params.id, data);
    if (!updated) {
      return res.status(404).json({ error: 'NotFound', message: 'Project not found.' });
    }
    return res.status(200).json({ data: updated });
  } catch (error) {
    return handleDbError(error, res, next);
  }
}

router.put('/:id', updateProjectHandler);
router.patch('/:id', updateProjectHandler);

router.delete('/:id', async (req, res, next) => {
  if (!isValidUuid(req.params.id)) {
    return res.status(400).json({ error: 'ValidationError', message: 'Invalid project ID format.' });
  }
  try {
    const deleted = await ProjectModel.remove(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'NotFound', message: 'Project not found.' });
    }
    return res.status(200).json({ data: deleted });
  } catch (error) {
    return handleDbError(error, res, next);
  }
});

router.get('/:projectId/services', async (req, res, next) => {
  if (!isValidUuid(req.params.projectId)) {
    return res.status(400).json({ error: 'ValidationError', message: 'Invalid project ID format.' });
  }
  try {
    const project = await ProjectModel.findById(req.params.projectId);
    if (!project) {
      return res.status(404).json({ error: 'NotFound', message: 'Project not found.' });
    }
    const services = await ServiceModel.findAll({ projectId: req.params.projectId });
    return res.status(200).json({ data: services, count: services.length });
  } catch (error) {
    return handleDbError(error, res, next);
  }
});

router.post('/:projectId/services', async (req, res, next) => {
  if (!isValidUuid(req.params.projectId)) {
    return res.status(400).json({ error: 'ValidationError', message: 'Invalid project ID format.' });
  }
  const { valid, errors, data } = validateServicePayload(req.body ?? {}, { partial: false });
  if (!valid) {
    return res.status(400).json({ error: 'ValidationError', message: errors[0], details: errors });
  }
  try {
    const project = await ProjectModel.findById(req.params.projectId);
    if (!project) {
      return res.status(404).json({ error: 'NotFound', message: 'Project not found.' });
    }
    const service = await ServiceModel.create({ ...data, projectId: req.params.projectId });
    return res.status(201).json({ data: service });
  } catch (error) {
    return handleDbError(error, res, next);
  }
});

export default router;
