import { env } from '../config/env.js';

export function createRateLimiter({ windowMs, max, keyPrefix = 'api' }) {
  const hits = new Map();

  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits.entries()) {
      if (now > entry.resetAt) hits.delete(key);
    }
  }, windowMs);
  cleanupTimer.unref?.();

  return function rateLimitMiddleware(req, res, next) {
    const now = Date.now();
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const key = `${keyPrefix}:${ip}`;
    let entry = hits.get(key);

    if (!entry || now > entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }

    entry.count += 1;
    const remaining = Math.max(0, max - entry.count);

    res.setHeader('RateLimit-Limit', String(max));
    res.setHeader('RateLimit-Remaining', String(remaining));

    if (entry.count > max) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error: 'TooManyRequests',
        message: `Rate limit exceeded. Retry in ${retryAfterSec} seconds.`,
      });
    }

    return next();
  };
}

export const apiRateLimiter = createRateLimiter({
  windowMs: env.security.rateLimitWindowMs,
  max: env.security.rateLimitMax,
  keyPrefix: 'api',
});

export const aiRateLimiter = createRateLimiter({
  windowMs: env.security.rateLimitWindowMs,
  max: env.security.aiRateLimitMax,
  keyPrefix: 'ai',
});
