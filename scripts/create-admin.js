import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const require = createRequire(new URL('../backend/package.json', import.meta.url));
const dotenv = require('dotenv');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

const rootEnv = path.join(ROOT_DIR, '.env');
if (fs.existsSync(rootEnv)) dotenv.config({ path: rootEnv });
else dotenv.config();

async function createAdmin() {
  const email = (process.argv[2] || process.env.ADMIN_EMAIL || 'admin@bookora.in').toLowerCase();
  const password = process.argv[3] || process.env.ADMIN_PASSWORD || 'ChangeAdmin@12345';
  const name = process.argv[4] || process.env.ADMIN_NAME || 'E-BOOKS Super Admin';

  const dbHost = process.env.DB_HOST || '127.0.0.1';
  const dbSsl =
    process.env.DB_SSL === 'true' ||
    (process.env.DB_SSL !== 'false' && (dbHost.includes('tidbcloud.com') || dbHost.includes('aivencloud.com')));

  const conn = await mysql.createConnection({
    host: dbHost,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'bookora',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'bookora_store',
    allowPublicKeyRetrieval: !dbSsl,
    ...(dbSsl
      ? { ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false' } }
      : {}),
  });

  try {
    const hash = await bcrypt.hash(password, Number(process.env.BCRYPT_ROUNDS || 12));
    await conn.execute(
      `INSERT INTO admins (name, email, password_hash, role, is_active)
       VALUES (?, ?, ?, 'super_admin', 1)
       ON DUPLICATE KEY UPDATE
         name = VALUES(name),
         password_hash = VALUES(password_hash),
         is_active = 1`,
      [name, email, hash]
    );
    console.log(`[E-BOOKS] Admin account ready: ${email}`);
  } finally {
    await conn.end();
  }
}

createAdmin().catch((err) => {
  console.error('[E-BOOKS] Admin creation failed:', err.message);
  process.exit(1);
});
