import { env } from '../config/env.js';

export class AppError extends Error {
  constructor(statusCode, message, code = 'APP_ERROR', details = null) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
    code: 'NOT_FOUND',
  });
}

export function errorHandler(err, req, res, _next) {
  if (err?.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({
      success: false,
      message: 'Uploaded file exceeds the allowed size limit.',
      code: 'FILE_TOO_LARGE',
    });
  }

  if (err?.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({
      success: false,
      message: 'A record with these unique details already exists.',
      code: 'DUPLICATE_ENTRY',
    });
  }

  if (err?.code === 'ER_ACCESS_DENIED_ERROR') {
    return res.status(503).json({
      success: false,
      message: 'Database authentication failed. Set DB_USER and DB_PASSWORD in E-BOOKS/.env, run "npm run db:init", and restart the server.',
      code: 'DB_AUTH_FAILED',
    });
  }

  if (err?.code === 'ER_BAD_DB_ERROR' || err?.code === 'ER_NO_SUCH_TABLE') {
    return res.status(503).json({
      success: false,
      message: 'E-BOOKS database tables are not initialized yet. Run "npm run db:init" in the E-BOOKS folder.',
      code: 'DB_NOT_INITIALIZED',
    });
  }

  const statusCode = err?.statusCode || 500;
  const message =
    statusCode >= 500 && env.isProduction
      ? 'An internal server error occurred. Please try again shortly.'
      : err?.message || 'Unexpected error';

  if (statusCode >= 500 && !env.isProduction) {
    console.error('[E-BOOKS ERROR]', err);
  }

  return res.status(statusCode).json({
    success: false,
    message,
    code: err?.code || (statusCode >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR'),
    ...(err?.details ? { details: err.details } : {}),
  });
}
