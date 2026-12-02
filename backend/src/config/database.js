import pg from 'pg';
import { env } from './env.js';

const { Pool } = pg;

const poolConfig = env.database.connectionString
  ? {
      connectionString: env.database.connectionString,
      ssl: env.database.ssl ? { rejectUnauthorized: false } : false,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 3000,
    }
  : {
      host: env.database.host,
      port: env.database.port,
      database: env.database.name,
      user: env.database.user,
      password: env.database.password,
      ssl: env.database.ssl ? { rejectUnauthorized: false } : false,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 3000,
    };

export const pool = new Pool(poolConfig);

pool.on('error', (error) => {
  console.error('[db] Unexpected PostgreSQL pool error:', error.message);
});

/**
 * Verifies PostgreSQL connectivity using a lightweight SELECT 1 query.
 * Returns structured status so callers can report degraded DB state cleanly.
 */
export async function checkDatabaseConnection() {
  try {
    const result = await pool.query('SELECT 1 AS ok, NOW() AS server_time');
    return {
      connected: true,
      serverTime: result.rows[0]?.server_time ?? null,
    };
  } catch (error) {
    return {
      connected: false,
      error: error.message,
    };
  }
}

export async function closeDatabasePool() {
  await pool.end();
}

const DB_UNAVAILABLE_CODES = new Set(['ECONNREFUSED', '42P01', '28P01', '3D000']);

export function isDatabaseUnavailableError(error) {
  return Boolean(error && DB_UNAVAILABLE_CODES.has(error.code));
}
