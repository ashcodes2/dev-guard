import dotenv from 'dotenv';

dotenv.config();

const parsePort = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) || parsed <= 0 ? fallback : parsed;
};

const aiProvider = (process.env.AI_PROVIDER || (process.env.OPENROUTER_API_KEY ? 'openrouter' : 'nvidia')).toLowerCase();
const defaultBaseUrl =
  aiProvider === 'openrouter' ? 'https://openrouter.ai/api/v1' : 'https://integrate.api.nvidia.com/v1';

const corsOriginRaw = process.env.CORS_ORIGIN || 'http://localhost:5173';
const corsOrigins = corsOriginRaw
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parsePort(process.env.PORT, 4000),
  corsOrigin: corsOrigins[0] || 'http://localhost:5173',
  corsOrigins,
  security: {
    apiKey: process.env.DEVGUARD_API_KEY || '',
    authRequired: process.env.AUTH_REQUIRED === 'true' || Boolean(process.env.DEVGUARD_API_KEY),
    rateLimitWindowMs: parsePort(process.env.RATE_LIMIT_WINDOW_MS, 60000),
    rateLimitMax: parsePort(process.env.RATE_LIMIT_MAX, 120),
    aiRateLimitMax: parsePort(process.env.AI_RATE_LIMIT_MAX, 20),
  },
  monitoring: {
    enabled: process.env.MONITORING_ENABLED !== 'false',
    tickIntervalMs: parsePort(process.env.MONITORING_TICK_MS, 10000),
    requestTimeoutMs: parsePort(process.env.MONITORING_TIMEOUT_MS, 5000),
    failureThreshold: parsePort(process.env.MONITORING_FAILURE_THRESHOLD, 3),
  },
  ai: {
    provider: aiProvider,
    apiKey: process.env.AI_API_KEY || process.env.OPENROUTER_API_KEY || process.env.NVIDIA_API_KEY || '',
    baseUrl: process.env.AI_API_BASE_URL || process.env.NVIDIA_API_BASE_URL || defaultBaseUrl,
    model: process.env.AI_MODEL || process.env.NVIDIA_MODEL || 'meta/llama-3.1-70b-instruct',
    timeoutMs: parsePort(process.env.AI_TIMEOUT_MS || process.env.NVIDIA_TIMEOUT_MS, 20000),
    siteUrl: process.env.OPENROUTER_SITE_URL || process.env.CORS_ORIGIN || 'http://localhost:5173',
    appName: process.env.OPENROUTER_APP_NAME || 'DevGuard AI',
  },
  nvidia: {
    apiKey: process.env.AI_API_KEY || process.env.OPENROUTER_API_KEY || process.env.NVIDIA_API_KEY || '',
    baseUrl: process.env.AI_API_BASE_URL || process.env.NVIDIA_API_BASE_URL || defaultBaseUrl,
    model: process.env.AI_MODEL || process.env.NVIDIA_MODEL || 'meta/llama-3.1-70b-instruct',
    timeoutMs: parsePort(process.env.AI_TIMEOUT_MS || process.env.NVIDIA_TIMEOUT_MS, 20000),
  },
  remediation: {
    executionTimeoutMs: parsePort(process.env.REMEDIATION_TIMEOUT_MS, 10000),
  },
  agent: {
    maxRetries: Math.min(parsePort(process.env.AGENT_MAX_RETRIES, 2), 5),
  },
  database: {
    connectionString: process.env.DATABASE_URL || '',
    host: process.env.PGHOST || 'localhost',
    port: parsePort(process.env.PGPORT, 5432),
    name: process.env.PGDATABASE || 'devguard',
    user: process.env.PGUSER || 'postgres',
    password: process.env.PGPASSWORD || 'postgres',
    ssl: process.env.PGSSL === 'true',
  },
};
