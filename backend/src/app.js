import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import morgan from 'morgan';
import { testDatabaseConnection } from './config/db.js';
import { COVERS_DIR, env, FRONTEND_DIST_DIR, PUBLIC_DIR } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import adminRoutes from './routes/admin.routes.js';
import authRoutes from './routes/auth.routes.js';
import booksRoutes from './routes/books.routes.js';
import libraryRoutes from './routes/library.routes.js';
import paymentsRoutes, { razorpayWebhookHandler } from './routes/payments.routes.js';
import settingsRoutes from './routes/settings.routes.js';
import { isR2Enabled } from './services/storage.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers with CSP supporting PDF.js workers, Razorpay Checkout, and Cloudflare R2 covers
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", 'https://checkout.razorpay.com'],
          frameSrc: ["'self'", 'https://api.razorpay.com', 'https://checkout.razorpay.com'],
          connectSrc: [
            "'self'",
            'https://api.razorpay.com',
            'https://lumberjack.razorpay.com',
            'https://checkout.razorpay.com',
            'https://*.r2.cloudflarestorage.com',
          ],
          imgSrc: ["'self'", 'data:', 'blob:', 'https://*.razorpay.com', 'https://*.r2.dev', 'https://*.r2.cloudflarestorage.com'],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          workerSrc: ["'self'", 'blob:'],
        },
      },
    })
  );

  // CORS configuration (supports comma-separated FRONTEND_URL origins in production)
  const configuredOrigins = String(env.frontendUrl || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  const allowedOrigins = new Set([
    ...configuredOrigins,
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:5000',
    'http://127.0.0.1:5000',
    'http://localhost:5050',
    'http://127.0.0.1:5050',
  ]);
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || allowedOrigins.has(origin.replace(/\/+$/, '')) || !env.isProduction) {
          return cb(null, true);
        }
        return cb(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
    })
  );

  if (env.nodeEnv !== 'test') {
    app.use(morgan('dev'));
  }

  // Global API rate limit
  app.use(
    '/api',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 600,
      standardHeaders: true,
      legacyHeaders: false,
    })
  );

  // Razorpay Webhook MUST receive exact raw body before express.json()
  app.post('/api/payments/webhook', express.raw({ type: 'application/json', limit: '1mb' }), razorpayWebhookHandler);

  // Standard JSON and URL-encoded body parsers
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  // Serve ONLY public book covers locally when present (NEVER /uploads/books!)
  app.use(
    '/uploads/covers',
    (_req, res, next) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
      res.setHeader('Cache-Control', 'public, max-age=604800');
      next();
    },
    express.static(COVERS_DIR)
  );

  // Health Check
  app.get('/api/health', async (_req, res) => {
    try {
      const db = await testDatabaseConnection();
      res.json({
        success: true,
        service: 'E-BOOKS API',
        status: 'healthy',
        storage: isR2Enabled() ? 'cloudflare-r2' : 'local',
        database: { connected: true, version: db?.version, ssl: env.db.ssl },
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      res.status(503).json({
        success: false,
        service: 'E-BOOKS API',
        status: 'degraded',
        database: { connected: false, error: err.message },
      });
    }
  });

  // REST API Routes
  app.use('/api/auth', authRoutes);
  app.use('/api/books', booksRoutes);
  app.use('/api', libraryRoutes);
  app.use('/api/payments', paymentsRoutes);
  app.use('/api/settings', settingsRoutes);
  app.use('/api/admin', adminRoutes);

  // Serve shared PWA public assets (manifest, sw.js, icons)
  if (fs.existsSync(PUBLIC_DIR)) {
    app.use(express.static(PUBLIC_DIR));
  }

  // Serve built React frontend in production or when dist exists
  if (fs.existsSync(FRONTEND_DIST_DIR)) {
    app.use(express.static(FRONTEND_DIST_DIR));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) {
        return next();
      }
      res.sendFile(path.join(FRONTEND_DIST_DIR, 'index.html'));
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
