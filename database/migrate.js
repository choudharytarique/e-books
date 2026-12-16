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

const rootEnv = path.join(ROOT_DIR, '.env');
if (fs.existsSync(rootEnv)) dotenv.config({ path: rootEnv });
else dotenv.config();

const dbHost = process.env.DB_HOST || '127.0.0.1';
const dbSsl =
  process.env.DB_SSL === 'true' ||
  (process.env.DB_SSL !== 'false' && (dbHost.includes('tidbcloud.com') || dbHost.includes('aivencloud.com')));

async function migrate() {
  const conn = await mysql.createConnection({
    host: dbHost,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'bookora',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'bookora_store',
    multipleStatements: true,
    charset: 'utf8mb4',
    allowPublicKeyRetrieval: !dbSsl,
    ...(dbSsl
      ? {
          ssl: {
            minVersion: 'TLSv1.2',
            rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false',
          },
        }
      : {}),
  });

  try {
    const migrationsDir = path.join(__dirname, 'migrations');
    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    for (const file of files) {
      const version = file.replace(/\.sql$/, '');
      const [applied] = await conn.execute('SELECT id FROM schema_migrations WHERE version = ?', [version]);
      if (applied.length > 0) {
        console.log(`[MIGRATE] Skipping already applied: ${version}`);
        continue;
      }
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      await conn.query(sql);
      await conn.execute('INSERT IGNORE INTO schema_migrations (version, description) VALUES (?, ?)', [
        version,
        `Applied ${file}`,
      ]);
      console.log(`[MIGRATE] Applied: ${version}`);
    }
    console.log('[MIGRATE] All migrations are up to date.');
  } finally {
    await conn.end();
  }
}

migrate().catch((err) => {
  console.error('[MIGRATE] Error:', err.message);
  process.exit(1);
});
