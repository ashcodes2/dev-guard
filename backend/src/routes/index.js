import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { aiRateLimiter, apiRateLimiter } from '../middleware/rateLimiter.js';
import healthRoutes from './health.routes.js';
import projectsRoutes from './projects.routes.js';
import servicesRoutes from './services.routes.js';
import monitoringRoutes from './monitoring.routes.js';
import incidentsRoutes from './incidents.routes.js';
import investigationsRoutes from './investigations.routes.js';
import remediationsRoutes from './remediations.routes.js';
import agentRoutes from './agent.routes.js';

const router = Router();

router.use('/health', healthRoutes);

router.use(apiRateLimiter);
router.use(requireAuth);

router.use('/projects', projectsRoutes);
router.use('/services', servicesRoutes);
router.use('/monitoring', monitoringRoutes);
router.use('/incidents', incidentsRoutes);
router.use('/investigations/analyze', aiRateLimiter);
router.use('/investigations', investigationsRoutes);
router.use('/remediations/generate', aiRateLimiter);
router.use('/remediations', remediationsRoutes);
router.use('/agent/runs/start', aiRateLimiter);
router.use('/agent', agentRoutes);

export default router;
