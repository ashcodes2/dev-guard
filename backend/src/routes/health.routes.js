import { Router } from 'express';
import { checkDatabaseConnection } from '../config/database.js';
import { env } from '../config/env.js';

const router = Router();

router.get('/', (_req, res) => {
  res.status(200).json({
    service: 'devguard-backend',
    status: 'ok',
    environment: env.nodeEnv,
    timestamp: new Date().toISOString(),
  });
});

router.get('/db', async (_req, res) => {
  const dbStatus = await checkDatabaseConnection();

  if (!dbStatus.connected) {
    return res.status(503).json({
      service: 'devguard-backend',
      database: 'disconnected',
      error: dbStatus.error,
    });
  }

  return res.status(200).json({
    service: 'devguard-backend',
    database: 'connected',
    serverTime: dbStatus.serverTime,
  });
});

export default router;
