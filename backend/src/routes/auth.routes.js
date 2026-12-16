import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { query, queryOne } from '../config/db.js';
import { env } from '../config/env.js';
import { requireCustomerAuth, signCustomerToken } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { validateBody } from '../middleware/validate.js';
import { sendPasswordResetEmail } from '../utils/helpers.js';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  skipSuccessfulRequests: true,
  requestWasSuccessful: (_req, res) => res.statusCode < 400 || res.statusCode >= 500,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many authentication attempts. Please try again later.', code: 'RATE_LIMITED' },
});

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  email: z.string().trim().toLowerCase().email('Valid email address is required').max(190),
  password: z.string().min(8, 'Password must be at least 8 characters').max(100),
  phone: z.string().trim().max(30).optional().or(z.literal('')),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Valid email address is required'),
  password: z.string().min(1, 'Password is required'),
});

const forgotSchema = z.object({
  email: z.string().trim().toLowerCase().email('Valid email address is required'),
});

const resetSchema = z.object({
  token: z.string().trim().min(20, 'Invalid reset token'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(100),
});

const profileSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  phone: z.string().trim().max(30).optional().nullable(),
  bio: z.string().trim().max(500).optional().nullable(),
  theme_preference: z.enum(['dark', 'light']).optional(),
});

const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(100),
});

router.post(
  '/register',
  authLimiter,
  validateBody(registerSchema),
  asyncHandler(async (req, res) => {
    const { name, email, password, phone } = req.body;

    const existing = await queryOne('SELECT id FROM users WHERE email = ?', [email]);
    if (existing) {
      throw new AppError(409, 'An account with this email already exists.', 'EMAIL_EXISTS');
    }

    const passwordHash = await bcrypt.hash(password, env.bcryptRounds);
    const result = await query(
      `INSERT INTO users (name, email, password_hash, phone, status, last_login_at)
       VALUES (?, ?, ?, ?, 'active', NOW())`,
      [name, email, passwordHash, phone || null]
    );

    const user = await queryOne(
      'SELECT id, name, email, phone, bio, avatar_url, theme_preference, status, created_at FROM users WHERE id = ?',
      [result.insertId]
    );
    const token = signCustomerToken(user);

    res.status(201).json({
      success: true,
      message: 'Welcome to E-BOOKS! Account created successfully.',
      data: { token, user },
    });
  })
);

router.post(
  '/login',
  authLimiter,
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;

    const user = await queryOne(
      'SELECT id, name, email, password_hash, phone, bio, avatar_url, theme_preference, status, created_at FROM users WHERE email = ?',
      [email]
    );

    if (!user) {
      throw new AppError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
    }

    if (user.status === 'suspended') {
      throw new AppError(403, 'Your account is suspended. Please contact E-BOOKS support.', 'ACCOUNT_SUSPENDED');
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      throw new AppError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
    }

    await query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);
    const token = signCustomerToken(user);
    delete user.password_hash;

    res.json({
      success: true,
      message: 'Logged in successfully.',
      data: { token, user },
    });
  })
);

router.post('/logout', (_req, res) => {
  res.json({ success: true, message: 'Logged out successfully.' });
});

router.post(
  '/forgot-password',
  authLimiter,
  validateBody(forgotSchema),
  asyncHandler(async (req, res) => {
    const { email } = req.body;
    const user = await queryOne('SELECT id, name, email, status FROM users WHERE email = ?', [email]);

    let devResetToken = null;
    if (user && user.status === 'active') {
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

      await query(
        'UPDATE users SET reset_token_hash = ?, reset_token_expires_at = DATE_ADD(NOW(), INTERVAL 30 MINUTE) WHERE id = ?',
        [tokenHash, user.id]
      );

      const resetUrl = `${env.frontendUrl}/reset-password?token=${rawToken}`;
      const mailResult = await sendPasswordResetEmail({ to: user.email, name: user.name, resetUrl });
      if (!env.isProduction && mailResult.mode === 'console') {
        devResetToken = rawToken;
      }
    }

    res.json({
      success: true,
      message: 'If an account exists for that email, password reset instructions have been issued.',
      ...(devResetToken ? { devResetToken } : {}),
    });
  })
);

router.post(
  '/reset-password',
  authLimiter,
  validateBody(resetSchema),
  asyncHandler(async (req, res) => {
    const { token, password } = req.body;
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

    const user = await queryOne(
      'SELECT id, status FROM users WHERE reset_token_hash = ? AND reset_token_expires_at > NOW()',
      [tokenHash]
    );

    if (!user) {
      throw new AppError(400, 'Reset token is invalid or has expired.', 'INVALID_RESET_TOKEN');
    }

    if (user.status === 'suspended') {
      throw new AppError(403, 'Account is suspended.', 'ACCOUNT_SUSPENDED');
    }

    const passwordHash = await bcrypt.hash(password, env.bcryptRounds);
    await query(
      'UPDATE users SET password_hash = ?, reset_token_hash = NULL, reset_token_expires_at = NULL WHERE id = ?',
      [passwordHash, user.id]
    );

    res.json({
      success: true,
      message: 'Password updated successfully. You can now log in.',
    });
  })
);

router.get(
  '/me',
  requireCustomerAuth,
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: { user: req.user },
    });
  })
);

router.put(
  '/profile',
  requireCustomerAuth,
  validateBody(profileSchema),
  asyncHandler(async (req, res) => {
    const { name, phone, bio, theme_preference } = req.body;
    await query(
      `UPDATE users
       SET name = ?, phone = ?, bio = ?, theme_preference = COALESCE(?, theme_preference)
       WHERE id = ?`,
      [name, phone || null, bio || null, theme_preference || null, req.user.id]
    );

    const updated = await queryOne(
      'SELECT id, name, email, phone, bio, avatar_url, theme_preference, status, created_at FROM users WHERE id = ?',
      [req.user.id]
    );

    res.json({
      success: true,
      message: 'Profile updated.',
      data: { user: updated },
    });
  })
);

router.put(
  '/password',
  requireCustomerAuth,
  validateBody(passwordChangeSchema),
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body;
    const row = await queryOne('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
    const ok = await bcrypt.compare(currentPassword, row.password_hash);
    if (!ok) {
      throw new AppError(400, 'Current password is incorrect.', 'WRONG_PASSWORD');
    }
    const newHash = await bcrypt.hash(newPassword, env.bcryptRounds);
    await query('UPDATE users SET password_hash = ? WHERE id = ?', [newHash, req.user.id]);
    res.json({ success: true, message: 'Password changed successfully.' });
  })
);

export default router;
