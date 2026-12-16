import jwt from 'jsonwebtoken';
import { queryOne } from '../config/db.js';
import { env } from '../config/env.js';
import { AppError } from './errorHandler.js';

function extractBearerToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return null;
}

export function signCustomerToken(user) {
  return jwt.sign(
    { sub: String(user.id), email: user.email, accountType: 'customer' },
    env.jwt.secret,
    { expiresIn: env.jwt.expiresIn }
  );
}

export function signAdminToken(admin) {
  return jwt.sign(
    { sub: String(admin.id), email: admin.email, role: admin.role, accountType: 'admin' },
    env.jwt.adminSecret,
    { expiresIn: env.jwt.adminExpiresIn }
  );
}

export async function requireCustomerAuth(req, _res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return next(new AppError(401, 'Authentication required. Please log in.', 'AUTH_REQUIRED'));
    }

    let payload;
    try {
      payload = jwt.verify(token, env.jwt.secret);
    } catch {
      return next(new AppError(401, 'Session expired or invalid. Please log in again.', 'INVALID_TOKEN'));
    }

    if (payload.accountType !== 'customer' || !payload.sub) {
      return next(new AppError(403, 'Invalid customer credentials.', 'FORBIDDEN'));
    }

    const user = await queryOne(
      'SELECT id, name, email, phone, bio, avatar_url, theme_preference, status, created_at FROM users WHERE id = ?',
      [payload.sub]
    );

    if (!user) {
      return next(new AppError(401, 'Account not found.', 'ACCOUNT_NOT_FOUND'));
    }

    if (user.status === 'suspended') {
      return next(new AppError(403, 'Your account has been suspended. Contact support.', 'ACCOUNT_SUSPENDED'));
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export async function optionalCustomerAuth(req, _res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      req.user = null;
      return next();
    }
    try {
      const payload = jwt.verify(token, env.jwt.secret);
      if (payload.accountType === 'customer' && payload.sub) {
        const user = await queryOne(
          'SELECT id, name, email, status, theme_preference FROM users WHERE id = ?',
          [payload.sub]
        );
        if (user && user.status === 'active') {
          req.user = user;
          return next();
        }
      }
    } catch {
      // Ignore invalid optional token
    }
    req.user = null;
    next();
  } catch (err) {
    next(err);
  }
}

export async function requireAdminAuth(req, _res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return next(new AppError(401, 'Admin authentication required.', 'ADMIN_AUTH_REQUIRED'));
    }

    let payload;
    try {
      payload = jwt.verify(token, env.jwt.adminSecret);
    } catch {
      return next(new AppError(401, 'Admin session expired or invalid.', 'INVALID_ADMIN_TOKEN'));
    }

    if (payload.accountType !== 'admin' || !payload.sub) {
      return next(new AppError(403, 'Admin privileges required.', 'ADMIN_FORBIDDEN'));
    }

    const admin = await queryOne(
      'SELECT id, name, email, role, is_active, last_login_at, created_at FROM admins WHERE id = ?',
      [payload.sub]
    );

    if (!admin || Number(admin.is_active) !== 1) {
      return next(new AppError(403, 'Admin account is disabled or unavailable.', 'ADMIN_DISABLED'));
    }

    req.admin = admin;
    next();
  } catch (err) {
    next(err);
  }
}
