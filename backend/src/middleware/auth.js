import crypto from 'node:crypto';
import { env } from '../config/env.js';

function timingSafeEquals(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Protects API routes when authentication is enabled (AUTH_REQUIRED=true or DEVGUARD_API_KEY set).
 * Health check endpoints remain public for container orchestrators and load balancers.
 */
export function requireAuth(req, res, next) {
  if (!env.security.authRequired) {
    return next();
  }

  if (!env.security.apiKey) {
    return res.status(503).json({
      error: 'AuthMisconfigured',
      message: 'Authentication is required but DEVGUARD_API_KEY is not configured.',
    });
  }

  const headerKey = req.headers['x-api-key'];
  const authHeader = req.headers.authorization;
  const bearerToken =
    typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : null;

  const provided = (typeof headerKey === 'string' && headerKey.trim()) || bearerToken;

  if (!provided || !timingSafeEquals(provided, env.security.apiKey)) {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Valid API key is required.',
    });
  }

  return next();
}
