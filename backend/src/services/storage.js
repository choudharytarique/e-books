import fs from 'node:fs';
import path from 'node:path';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../config/env.js';
import { resolveUploadPath, safeUnlink } from '../utils/helpers.js';

let r2Client = null;

export function isR2Enabled() {
  return Boolean(
    env.r2.enabled &&
      env.r2.endpoint &&
      env.r2.accessKeyId &&
      env.r2.secretAccessKey &&
      env.r2.bucketName
  );
}

export function getR2Client() {
  if (!isR2Enabled()) return null;
  if (!r2Client) {
    r2Client = new S3Client({
      region: env.r2.region || 'auto',
      endpoint: env.r2.endpoint,
      forcePathStyle: Boolean(env.r2.forcePathStyle),
      credentials: {
        accessKeyId: env.r2.accessKeyId,
        secretAccessKey: env.r2.secretAccessKey,
      },
    });
  }
  return r2Client;
}

export function isR2Path(storedPath) {
  return typeof storedPath === 'string' && storedPath.startsWith('r2:');
}

export function toR2Key(storedPath) {
  return isR2Path(storedPath) ? storedPath.slice(3).replace(/^\/+/, '') : null;
}

export function resolveCoverUrl(bookId, coverPath) {
  if (!coverPath) return null;
  if (/^https?:\/\//i.test(coverPath)) return coverPath;
  if (isR2Path(coverPath)) {
    const key = toR2Key(coverPath);
    if (env.r2.publicUrl) {
      return `${env.r2.publicUrl}/${key}`;
    }
    return `/api/books/${bookId}/cover?v=${encodeURIComponent(path.basename(key))}`;
  }
  return `/${coverPath.replace(/^\/+/, '')}`;
}

export async function uploadLocalFileToStorage({ localAbsolutePath, folder, filename, contentType }) {
  const client = getR2Client();
  if (!client) {
    return `uploads/${folder}/${filename}`;
  }

  const key = `${folder}/${filename}`;
  const stat = await fs.promises.stat(localAbsolutePath);
  const fileStream = fs.createReadStream(localAbsolutePath);
  try {
    await client.send(
      new PutObjectCommand({
        Bucket: env.r2.bucketName,
        Key: key,
        Body: fileStream,
        ContentLength: stat.size,
        ContentType: contentType,
        CacheControl: folder === 'covers' ? 'public, max-age=604800' : 'private, no-store',
      })
    );
  } finally {
    if (!fileStream.destroyed) {
      fileStream.destroy();
    }
  }

  // Remove ephemeral local file once safely persisted in R2
  try {
    if (fs.existsSync(localAbsolutePath)) fs.unlinkSync(localAbsolutePath);
  } catch {
    // ignore temp cleanup failure
  }

  return `r2:${key}`;
}

export async function uploadBufferToR2({ buffer, key, contentType }) {
  const client = getR2Client();
  if (!client) return null;
  await client.send(
    new PutObjectCommand({
      Bucket: env.r2.bucketName,
      Key: key,
      Body: buffer,
      ContentType: contentType,
      CacheControl: 'private, no-store',
    })
  );
  return `r2:${key}`;
}

export async function deleteStoredAsset(storedPath) {
  if (!storedPath) return false;
  if (isR2Path(storedPath)) {
    const client = getR2Client();
    if (!client) return false;
    try {
      await client.send(
        new DeleteObjectCommand({
          Bucket: env.r2.bucketName,
          Key: toR2Key(storedPath),
        })
      );
      return true;
    } catch {
      return false;
    }
  }
  return safeUnlink(storedPath);
}

export async function getStoredBuffer(storedPath) {
  if (isR2Path(storedPath)) {
    const client = getR2Client();
    if (!client) throw new Error('Cloudflare R2 is not configured for stored R2 object.');
    const resp = await client.send(
      new GetObjectCommand({
        Bucket: env.r2.bucketName,
        Key: toR2Key(storedPath),
      })
    );
    const bytes = await resp.Body.transformToByteArray();
    return Buffer.from(bytes);
  }
  const abs = resolveUploadPath(storedPath);
  if (!abs || !fs.existsSync(abs)) {
    throw new Error('Local asset file not found.');
  }
  return fs.promises.readFile(abs);
}

export async function getR2ObjectMeta(storedPath) {
  const client = getR2Client();
  if (!client || !isR2Path(storedPath)) return null;
  return client.send(
    new HeadObjectCommand({
      Bucket: env.r2.bucketName,
      Key: toR2Key(storedPath),
    })
  );
}

export async function getR2ObjectStream(storedPath, { rangeHeader = null } = {}) {
  const client = getR2Client();
  if (!client) throw new Error('Cloudflare R2 is not configured.');
  const cmd = new GetObjectCommand({
    Bucket: env.r2.bucketName,
    Key: toR2Key(storedPath),
    ...(rangeHeader ? { Range: rangeHeader } : {}),
  });
  return client.send(cmd);
}

export async function getPresignedDownloadUrl(storedPath, { filename = 'ebook', expiresInSeconds = 120 } = {}) {
  const client = getR2Client();
  if (!client || !isR2Path(storedPath)) return null;
  const safeName = String(filename).replace(/[^a-zA-Z0-9._ -]/g, '_');
  const cmd = new GetObjectCommand({
    Bucket: env.r2.bucketName,
    Key: toR2Key(storedPath),
    ResponseContentDisposition: `attachment; filename="${safeName}.pdf"`,
    ResponseContentType: 'application/pdf',
  });
  return getSignedUrl(client, cmd, { expiresIn: expiresInSeconds });
}
