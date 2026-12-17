import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import nodemailer from 'nodemailer';
import { PDFDocument } from 'pdf-lib';
import { env, PREVIEWS_DIR, ROOT_DIR, UPLOADS_DIR } from '../config/env.js';
import { getStoredBuffer, isR2Enabled, isR2Path, uploadBufferToR2 } from '../services/storage.js';

export function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || `item-${Date.now()}`;
}

export function generateOrderNumber() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `BKR-${datePart}-${randPart}`;
}

export function toPaise(inrAmount) {
  const num = Number(inrAmount || 0);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num * 100);
}

export function getEffectivePriceInr(book) {
  if (!book || Number(book.is_free) === 1) return 0;
  const base = Number(book.price_inr || 0);
  const disc = book.discount_price_inr !== null && book.discount_price_inr !== undefined
    ? Number(book.discount_price_inr)
    : null;
  if (disc !== null && Number.isFinite(disc) && disc >= 0 && disc < base) {
    return disc;
  }
  return Math.max(0, base);
}

export function resolveUploadPath(relativePath) {
  if (!relativePath || typeof relativePath !== 'string') return null;
  const normalized = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  const candidate = path.resolve(ROOT_DIR, normalized);
  const uploadsRoot = path.resolve(UPLOADS_DIR);
  if (!candidate.startsWith(uploadsRoot + path.sep) && candidate !== uploadsRoot) {
    return null;
  }
  return candidate;
}

export function safeUnlink(relativePath) {
  const resolved = resolveUploadPath(relativePath);
  if (!resolved) return false;
  try {
    if (fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export async function getPdfPageCount(absolutePath) {
  try {
    const stat = await fs.promises.stat(absolutePath);
    if (!stat.isFile() || stat.size === 0) {
      return null;
    }

    // Stream-scan first so high-page-count PDFs never OOM Render's 512 MB limit.
    const streamedCount = await new Promise((resolve) => {
      const stream = fs.createReadStream(absolutePath, { highWaterMark: 256 * 1024 });
      let tail = '';
      let maxPagesTreeCount = 0;
      let leafPageMatches = 0;

      stream.on('data', (chunk) => {
        const text = tail + chunk.toString('latin1');
        if (text.length <= 512) {
          tail = text;
          return;
        }
        const scanEnd = text.length - 512;
        const windowText = text.slice(0, scanEnd);

        const pagesMatches = windowText.matchAll(/\/Type\s*\/Pages\b[\s\S]{0,220}?\/Count\s+(\d+)/g);
        for (const m of pagesMatches) {
          const count = Number(m[1]);
          if (Number.isFinite(count) && count > maxPagesTreeCount) {
            maxPagesTreeCount = count;
          }
        }

        const leafMatches = windowText.match(/\/Type\s*\/Page\b(?!s)/g);
        if (leafMatches) {
          leafPageMatches += leafMatches.length;
        }

        tail = text.slice(-512);
      });

      stream.on('end', () => {
        if (tail) {
          const pagesMatches = tail.matchAll(/\/Type\s*\/Pages\b[\s\S]{0,220}?\/Count\s+(\d+)/g);
          for (const m of pagesMatches) {
            const count = Number(m[1]);
            if (Number.isFinite(count) && count > maxPagesTreeCount) {
              maxPagesTreeCount = count;
            }
          }
          const leafMatches = tail.match(/\/Type\s*\/Page\b(?!s)/g);
          if (leafMatches) {
            leafPageMatches += leafMatches.length;
          }
        }
        const detected = maxPagesTreeCount || leafPageMatches;
        resolve(detected > 0 ? detected : null);
      });

      stream.on('error', () => resolve(null));
    });

    if (streamedCount) {
      return streamedCount;
    }

    // Fall back to pdf-lib only for small (<= 2 MB) PDFs that use compressed /ObjStm object streams.
    if (stat.size <= 2 * 1024 * 1024) {
      const bytes = await fs.promises.readFile(absolutePath);
      const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
      return doc.getPageCount();
    }

    return null;
  } catch {
    return null;
  }
}

export async function getOrCreatePreviewPdf(bookId, sourceStoredPath, previewPagesCount = 5) {
  const pagesLimit = Math.max(1, Number(previewPagesCount) || 5);

  if (isR2Path(sourceStoredPath)) {
    const previewKey = `previews/preview-${bookId}-p${pagesLimit}.pdf`;
    const r2PreviewPath = `r2:${previewKey}`;
    try {
      const { getR2ObjectMeta } = await import('../services/storage.js');
      await getR2ObjectMeta(r2PreviewPath);
      return r2PreviewPath;
    } catch {
      // Not cached in R2 yet — slice from source PDF
    }

    const bytes = await getStoredBuffer(sourceStoredPath);
    const srcDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const totalPages = srcDoc.getPageCount();
    const count = Math.min(totalPages, pagesLimit);
    if (count >= totalPages) {
      return sourceStoredPath;
    }

    const previewDoc = await PDFDocument.create();
    const copiedPages = await previewDoc.copyPages(
      srcDoc,
      Array.from({ length: count }, (_, idx) => idx)
    );
    for (const page of copiedPages) previewDoc.addPage(page);
    const previewBytes = Buffer.from(await previewDoc.save());

    if (isR2Enabled()) {
      await uploadBufferToR2({ buffer: previewBytes, key: previewKey, contentType: 'application/pdf' });
      return r2PreviewPath;
    }
    return sourceStoredPath;
  }

  // Local filesystem path
  const sourceAbsolutePath = path.isAbsolute(sourceStoredPath)
    ? sourceStoredPath
    : resolveUploadPath(sourceStoredPath);
  if (!sourceAbsolutePath || !fs.existsSync(sourceAbsolutePath)) {
    throw new Error('Source PDF not found.');
  }

  await fs.promises.mkdir(PREVIEWS_DIR, { recursive: true });
  const stat = await fs.promises.stat(sourceAbsolutePath);
  const cacheName = `preview-${bookId}-p${pagesLimit}-${Math.floor(stat.mtimeMs)}.pdf`;
  const cachePath = path.join(PREVIEWS_DIR, cacheName);

  if (fs.existsSync(cachePath)) {
    return cachePath;
  }

  const bytes = await fs.promises.readFile(sourceAbsolutePath);
  const srcDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const totalPages = srcDoc.getPageCount();
  const count = Math.min(totalPages, pagesLimit);

  if (count >= totalPages) {
    return sourceAbsolutePath;
  }

  const previewDoc = await PDFDocument.create();
  const pageIndices = Array.from({ length: count }, (_, idx) => idx);
  const copiedPages = await previewDoc.copyPages(srcDoc, pageIndices);
  for (const page of copiedPages) {
    previewDoc.addPage(page);
  }
  const previewBytes = await previewDoc.save();
  await fs.promises.writeFile(cachePath, previewBytes);
  return cachePath;
}

export async function sendPasswordResetEmail({ to, name, resetUrl }) {
  if (!env.smtp.host || !env.smtp.user || !env.smtp.pass) {
    if (!env.isProduction) {
      console.log(`[E-BOOKS DEV SMTP] Password reset for ${to}: ${resetUrl}`);
    }
    return { sent: false, mode: 'console' };
  }

  const transporter = nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.secure,
    auth: {
      user: env.smtp.user,
      pass: env.smtp.pass,
    },
  });

  await transporter.sendMail({
    from: env.smtp.from,
    to,
    subject: 'E-BOOKS Password Reset Request',
    html: `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px;background:#0b1120;color:#e2e8f0;border-radius:12px;">
        <h2 style="color:#00f0ff;margin:0 0 12px;">E-BOOKS — Reset Your Password</h2>
        <p>Hi ${name || 'Reader'},</p>
        <p>We received a request to reset your E-BOOKS account password. Click the button below within 30 minutes:</p>
        <p style="margin:24px 0;">
          <a href="${resetUrl}" style="background:#00f0ff;color:#070b14;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:bold;">Reset Password</a>
        </p>
        <p style="font-size:12px;color:#94a3b8;">If you didn't request this, you can safely ignore this email.</p>
      </div>
    `,
  });

  return { sent: true, mode: 'smtp' };
}
