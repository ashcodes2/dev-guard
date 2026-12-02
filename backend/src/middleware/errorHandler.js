import { env } from '../config/env.js';

export function notFoundHandler(req, res) {
  res.status(404).json({
    error: 'Not Found',
    message: `Route ${req.method} ${req.originalUrl} does not exist`,
  });
}

export function errorHandler(err, _req, res, _next) {
  const statusCode = err.statusCode || 500;
  const payload = {
    error: err.name || 'InternalServerError',
    message: err.message || 'An unexpected error occurred',
  };

  if (env.nodeEnv === 'development' && err.stack) {
    payload.stack = err.stack;
  }

  console.error('[error]', err.message);
  res.status(statusCode).json(payload);
}
