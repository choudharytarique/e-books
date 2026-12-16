import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const BACKUP_DIR = path.join(ROOT_DIR, 'database', 'backups');

const require = createRequire(new URL('../backend/package.json', import.meta.url));
const dotenv = require('dotenv');

const rootEnv = path.join(ROOT_DIR, '.env');
if (fs.existsSync(rootEnv)) dotenv.config({ path: rootEnv });
else dotenv.config();

const DB_HOST = process.env.DB_HOST || '127.0.0.1';
const DB_PORT = String(process.env.DB_PORT || 3306);
const DB_NAME = process.env.DB_NAME || 'bookora_store';
const DB_USER = process.env.DB_USER || 'root';
const DB_PASSWORD = process.env.DB_PASSWORD || '';

fs.mkdirSync(BACKUP_DIR, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const outFile = path.join(BACKUP_DIR, `${DB_NAME}-backup-${stamp}.sql`);

const mysqldumpCandidates = [
  'mysqldump',
  'C:\\Program Files\\MySQL\\MySQL Server 8.0\\bin\\mysqldump.exe',
];

let dumpBin = 'mysqldump';
for (const candidate of mysqldumpCandidates) {
  if (candidate.includes('\\') && fs.existsSync(candidate)) {
    dumpBin = candidate;
    break;
  }
}

console.log(`[E-BOOKS BACKUP] Exporting "${DB_NAME}" to ${outFile}...`);
const result = spawnSync(
  dumpBin,
  [
    `-h${DB_HOST}`,
    `-P${DB_PORT}`,
    `-u${DB_USER}`,
    '--single-transaction',
    '--routines',
    '--triggers',
    '--set-gtid-purged=OFF',
    DB_NAME,
  ],
  {
    env: { ...process.env, MYSQL_PWD: DB_PASSWORD },
    encoding: 'utf8',
    maxBuffer: 50 * 1024 * 1024,
  }
);

if (result.status !== 0) {
  console.error('[E-BOOKS BACKUP] Failed:', result.stderr || result.error?.message);
  process.exit(1);
}

fs.writeFileSync(outFile, result.stdout, 'utf8');
console.log(`[E-BOOKS BACKUP] Backup saved (${(Buffer.byteLength(result.stdout) / 1024).toFixed(1)} KB): ${outFile}`);
