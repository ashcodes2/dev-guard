import app from './app.js';
import { env } from './config/env.js';
import { closeDatabasePool } from './config/database.js';
import { monitoringEngine } from './services/monitoringEngine.js';

if (env.nodeEnv === 'production' && env.security.authRequired && !env.security.apiKey) {
  console.error('[server] Fatal: AUTH_REQUIRED=true in production but DEVGUARD_API_KEY is missing.');
  process.exit(1);
}

const server = app.listen(env.port, '0.0.0.0', () => {
  console.log(`[server] DevGuard AI backend listening on http://0.0.0.0:${env.port} (${env.nodeEnv})`);
  if (env.monitoring.enabled) {
    monitoringEngine.start();
  }
});

const shutdown = async (signal) => {
  console.log(`[server] Received ${signal}. Closing HTTP server and PostgreSQL pool...`);
  monitoringEngine.stop();
  server.close(async () => {
    await closeDatabasePool();
    process.exit(0);
  });
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
