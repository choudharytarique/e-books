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
const { PutObjectCommand, S3Client } = require('@aws-sdk/client-s3');

const rootEnv = path.join(ROOT_DIR, '.env');
if (fs.existsSync(rootEnv)) dotenv.config({ path: rootEnv });
else dotenv.config();

const accountId = process.env.R2_ACCOUNT_ID || '';
const endpoint = process.env.R2_ENDPOINT || (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : '');
const accessKeyId = process.env.R2_ACCESS_KEY_ID || '';
const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY || '';
const bucketName = process.env.R2_BUCKET_NAME || '';

if (!endpoint || !accessKeyId || !secretAccessKey || !bucketName) {
  console.error('[E-BOOKS R2 MIGRATION] Missing R2 credentials in .env (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME).');
  process.exit(1);
}

const s3 = new S3Client({
  region: process.env.R2_REGION || 'auto',
  endpoint,
  forcePathStyle: process.env.R2_FORCE_PATH_STYLE === 'true' || endpoint.includes('supabase.co'),
  credentials: { accessKeyId, secretAccessKey },
});

function guessMime(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.pdf') return 'application/pdf';
  if (ext === '.svg') return 'image/svg+xml';
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  return 'image/jpeg';
}

async function uploadIfLocal(storedPath, folder) {
  if (!storedPath || storedPath.startsWith('r2:') || /^https?:\/\//i.test(storedPath)) {
    return storedPath;
  }
  const cleanRel = storedPath.replace(/^\/+/, '');
  const abs = path.resolve(ROOT_DIR, cleanRel);
  if (!fs.existsSync(abs)) {
    console.warn(`[R2 MIGRATION] Skipping missing local file: ${cleanRel}`);
    return storedPath;
  }
  const filename = path.basename(abs);
  const key = `${folder}/${filename}`;
  const body = await fs.promises.readFile(abs);
  await s3.send(
    new PutObjectCommand({
      Bucket: bucketName,
      Key: key,
      Body: body,
      ContentType: guessMime(abs),
      CacheControl: folder === 'covers' ? 'public, max-age=604800' : 'private, no-store',
    })
  );
  console.log(`[R2 MIGRATION] Uploaded ${cleanRel} -> r2:${key}`);
  return `r2:${key}`;
}

async function main() {
  const dbHost = process.env.DB_HOST || '127.0.0.1';
  const dbSsl =
    process.env.DB_SSL === 'true' ||
    (process.env.DB_SSL !== 'false' && (dbHost.includes('tidbcloud.com') || dbHost.includes('aivencloud.com')));

  const conn = await mysql.createConnection({
    host: dbHost,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'bookora_store',
    allowPublicKeyRetrieval: !dbSsl,
    ...(dbSsl
      ? { ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false' } }
      : {}),
  });

  try {
    const [books] = await conn.execute('SELECT id, title, cover_path, pdf_path FROM books');
    for (const book of books) {
      const nextPdf = await uploadIfLocal(book.pdf_path, 'books');
      const nextCover = await uploadIfLocal(book.cover_path, 'covers');
      if (nextPdf !== book.pdf_path || nextCover !== book.cover_path) {
        await conn.execute('UPDATE books SET pdf_path = ?, cover_path = ? WHERE id = ?', [
          nextPdf,
          nextCover,
          book.id,
        ]);
        console.log(`[R2 MIGRATION] Updated DB record for "${book.title}" (ID ${book.id})`);
      }
    }
    console.log('[R2 MIGRATION] Completed successfully! Local files preserved safely.');
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('[R2 MIGRATION] Failed:', err.message);
  process.exit(1);
});
