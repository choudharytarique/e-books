import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ROOT_DIR = path.resolve(__dirname, '..', '..', '..');
export const BACKEND_DIR = path.resolve(__dirname, '..', '..');
export const UPLOADS_DIR = path.join(ROOT_DIR, 'uploads');
export const COVERS_DIR = path.join(UPLOADS_DIR, 'covers');
export const BOOKS_DIR = path.join(UPLOADS_DIR, 'books');
export const PREVIEWS_DIR = path.join(UPLOADS_DIR, 'books', 'previews');
export const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
export const FRONTEND_DIST_DIR = path.join(ROOT_DIR, 'frontend', 'dist');

// Load .env from root first, then backend fallback
const rootEnvPath = path.join(ROOT_DIR, '.env');
const backendEnvPath = path.join(BACKEND_DIR, '.env');
if (fs.existsSync(rootEnvPath)) {
  dotenv.config({ path: rootEnvPath });
} else if (fs.existsSync(backendEnvPath)) {
  dotenv.config({ path: backendEnvPath });
} else {
  dotenv.config();
}

const dbHost = process.env.DB_HOST || '127.0.0.1';
const dbSsl =
  process.env.DB_SSL === 'true' ||
  (process.env.DB_SSL !== 'false' && (dbHost.includes('tidbcloud.com') || dbHost.includes('aivencloud.com')));

const r2AccountId = process.env.R2_ACCOUNT_ID || '';
const r2AccessKeyId = process.env.R2_ACCESS_KEY_ID || '';
const r2SecretAccessKey = process.env.R2_SECRET_ACCESS_KEY || '';
const r2BucketName = process.env.R2_BUCKET_NAME || '';
const r2Endpoint =
  process.env.R2_ENDPOINT || (r2AccountId ? `https://${r2AccountId}.r2.cloudflarestorage.com` : '');

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  port: Number(process.env.PORT || 5000),
  appName: process.env.APP_NAME || 'E-BOOKS',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  backendUrl: process.env.BACKEND_URL || 'http://localhost:5000',

  db: {
    host: dbHost,
    port: Number(process.env.DB_PORT || 3306),
    name: process.env.DB_NAME || 'bookora_store',
    user: process.env.DB_USER || 'bookora',
    password: process.env.DB_PASSWORD || '',
    connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 10),
    ssl: dbSsl,
    sslRejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false',
  },

  r2: {
    enabled:
      process.env.STORAGE_DRIVER === 'r2' ||
      Boolean(r2Endpoint && r2AccessKeyId && r2SecretAccessKey && r2BucketName),
    accountId: r2AccountId,
    accessKeyId: r2AccessKeyId,
    secretAccessKey: r2SecretAccessKey,
    bucketName: r2BucketName,
    endpoint: r2Endpoint,
    region: process.env.R2_REGION || 'auto',
    forcePathStyle: process.env.R2_FORCE_PATH_STYLE === 'true' || r2Endpoint.includes('supabase.co'),
    publicUrl: (process.env.R2_PUBLIC_URL || '').replace(/\/+$/, ''),
  },

  jwt: {
    secret: process.env.JWT_SECRET || 'bookora_dev_customer_secret_please_override_in_env',
    adminSecret: process.env.JWT_ADMIN_SECRET || 'bookora_dev_admin_secret_please_override_in_env',
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    adminExpiresIn: process.env.JWT_ADMIN_EXPIRES_IN || '12h',
  },

  bcryptRounds: Number(process.env.BCRYPT_ROUNDS || 12),

  razorpay: {
    mode: (process.env.RAZORPAY_MODE || 'test').toLowerCase() === 'live' ? 'live' : 'test',
    test: {
      keyId: process.env.RAZORPAY_TEST_KEY_ID || '',
      keySecret: process.env.RAZORPAY_TEST_KEY_SECRET || '',
      webhookSecret: process.env.RAZORPAY_TEST_WEBHOOK_SECRET || '',
    },
    live: {
      keyId: process.env.RAZORPAY_LIVE_KEY_ID || '',
      keySecret: process.env.RAZORPAY_LIVE_KEY_SECRET || '',
      webhookSecret: process.env.RAZORPAY_LIVE_WEBHOOK_SECRET || '',
    },
  },

  uploads: {
    maxPdfSizeMb: Number(process.env.MAX_PDF_SIZE_MB || 50),
    maxCoverSizeMb: Number(process.env.MAX_COVER_SIZE_MB || 5),
  },

  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || 'E-BOOKS <noreply@ebooks-store.in>',
  },
};

export function getActiveRazorpayConfig() {
  const mode = env.razorpay.mode;
  const creds = env.razorpay[mode];
  return {
    mode,
    keyId: creds.keyId,
    keySecret: creds.keySecret,
    webhookSecret: creds.webhookSecret,
    isConfigured: Boolean(creds.keyId && creds.keySecret && !creds.keyId.includes('your_')),
  };
}
