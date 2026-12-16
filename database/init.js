import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateSampleAssets } from '../scripts/generate-sample-assets.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const require = createRequire(new URL('../backend/package.json', import.meta.url));
const dotenv = require('dotenv');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

const rootEnv = path.join(ROOT_DIR, '.env');
if (fs.existsSync(rootEnv)) {
  dotenv.config({ path: rootEnv });
} else {
  dotenv.config();
}

const DB_HOST = process.env.DB_HOST || '127.0.0.1';
const DB_PORT = Number(process.env.DB_PORT || 3306);
const DB_NAME = process.env.DB_NAME || 'bookora_store';
const DB_USER = process.env.DB_USER || 'bookora';
const DB_PASSWORD = process.env.DB_PASSWORD || '';
const DB_SSL =
  process.env.DB_SSL === 'true' ||
  (process.env.DB_SSL !== 'false' && (DB_HOST.includes('tidbcloud.com') || DB_HOST.includes('aivencloud.com')));

async function main() {
  console.log(`[E-BOOKS DB INIT] Connecting to ${DB_HOST}:${DB_PORT} as "${DB_USER}" (SSL=${DB_SSL})...`);

  const conn = await mysql.createConnection({
    host: DB_HOST,
    port: DB_PORT,
    user: DB_USER,
    password: DB_PASSWORD,
    multipleStatements: true,
    charset: 'utf8mb4',
    allowPublicKeyRetrieval: !DB_SSL,
    ...(DB_SSL
      ? {
          ssl: {
            minVersion: 'TLSv1.2',
            rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false',
          },
        }
      : {}),
  });

  try {
    await conn.query(
      `CREATE DATABASE IF NOT EXISTS \`${DB_NAME.replace(/`/g, '')}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    await conn.query(`USE \`${DB_NAME.replace(/`/g, '')}\``);
    console.log(`[BOOKORA DB INIT] Database "${DB_NAME}" ready.`);

    const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
    await conn.query(schemaSql);
    console.log('[BOOKORA DB INIT] Schema applied successfully.');

    const migration001 = fs.readFileSync(path.join(__dirname, 'migrations', '001_initial_schema.sql'), 'utf8');
    await conn.query(migration001);

    const assets = generateSampleAssets();
    console.log(`[BOOKORA DB INIT] Generated ${assets.length} sample covers & PDFs.`);

    const seedSql = fs.readFileSync(path.join(__dirname, 'seed.sql'), 'utf8');
    await conn.query(seedSql);
    console.log('[BOOKORA DB INIT] Seed data applied.');

    const adminName = process.env.ADMIN_NAME || 'BOOKORA Super Admin';
    const adminEmail = (process.env.ADMIN_EMAIL || 'admin@bookora.in').toLowerCase();
    const adminPassword = process.env.ADMIN_PASSWORD || 'ChangeAdmin@12345';
    const rounds = Number(process.env.BCRYPT_ROUNDS || 12);

    const [existingAdmins] = await conn.execute('SELECT id FROM admins WHERE email = ?', [adminEmail]);
    if (existingAdmins.length === 0) {
      const hash = await bcrypt.hash(adminPassword, rounds);
      await conn.execute(
        'INSERT INTO admins (name, email, password_hash, role, is_active) VALUES (?, ?, ?, ?, 1)',
        [adminName, adminEmail, hash, 'super_admin']
      );
      console.log(`[BOOKORA DB INIT] Created initial admin: ${adminEmail}`);
    } else {
      console.log(`[BOOKORA DB INIT] Admin already exists: ${adminEmail}`);
    }

    console.log('[BOOKORA DB INIT] Completed successfully!');
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('[BOOKORA DB INIT] Failed:', err.message);
  process.exit(1);
});
