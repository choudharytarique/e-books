import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { query } from '../config/db.js';
import { BOOKS_DIR, COVERS_DIR, env } from '../config/env.js';
import { AppError } from './errorHandler.js';

fs.mkdirSync(COVERS_DIR, { recursive: true });
fs.mkdirSync(BOOKS_DIR, { recursive: true });

const COVER_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const COVER_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const PDF_MIMES = new Set(['application/pdf', 'application/x-pdf']);
const GENERIC_MIMES = new Set(['', 'application/octet-stream', 'binary/octet-stream']);

export function detectMagicFileType(filePath) {
  const fd = fs.openSync(filePath, 'r');
  try {
    const buffer = Buffer.alloc(16);
    const bytesRead = fs.readSync(fd, buffer, 0, 16, 0);
    if (bytesRead < 4) return null;

    // PDF: %PDF-
    if (buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
      return 'pdf';
    }
    // JPEG: FF D8 FF
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
      return 'jpeg';
    }
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    ) {
      return 'png';
    }
    // WebP: RIFF....WEBP
    if (
      bytesRead >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      return 'webp';
    }

    return null;
  } finally {
    fs.closeSync(fd);
  }
}

export async function getUploadLimits() {
  let maxPdfMb = env.uploads.maxPdfSizeMb;
  let maxCoverMb = env.uploads.maxCoverSizeMb;
  try {
    const rows = await query(
      "SELECT setting_key, setting_value FROM settings WHERE setting_key IN ('max_pdf_size_mb', 'max_cover_size_mb')"
    );
    for (const r of rows) {
      if (r.setting_key === 'max_pdf_size_mb' && Number(r.setting_value) > 0) {
        maxPdfMb = Number(r.setting_value);
      }
      if (r.setting_key === 'max_cover_size_mb' && Number(r.setting_value) > 0) {
        maxCoverMb = Number(r.setting_value);
      }
    }
  } catch {
    // Fallback to env limits if settings table unavailable
  }
  return {
    maxPdfBytes: maxPdfMb * 1024 * 1024,
    maxCoverBytes: maxCoverMb * 1024 * 1024,
    maxPdfMb,
    maxCoverMb,
  };
}

const storage = multer.diskStorage({
  destination: (_req, file, cb) => {
    if (file.fieldname === 'cover') {
      return cb(null, COVERS_DIR);
    }
    if (file.fieldname === 'pdf') {
      return cb(null, BOOKS_DIR);
    }
    return cb(new AppError(400, `Unsupported upload field: ${file.fieldname}`, 'INVALID_UPLOAD_FIELD'));
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = file.fieldname === 'pdf' ? '.pdf' : COVER_EXTS.has(ext) ? ext : '.png';
    cb(null, `${crypto.randomUUID()}${safeExt}`);
  },
});

function fileFilter(_req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mime = String(file.mimetype || '').toLowerCase();
  if (file.fieldname === 'pdf') {
    if (ext !== '.pdf' && !PDF_MIMES.has(mime) && !(GENERIC_MIMES.has(mime) && !ext)) {
      return cb(new AppError(400, 'Book file must be a valid PDF (.pdf).', 'INVALID_PDF_TYPE'));
    }
    return cb(null, true);
  }
  if (file.fieldname === 'cover') {
    if (!COVER_EXTS.has(ext) && !COVER_MIMES.has(mime) && !(GENERIC_MIMES.has(mime) && !ext)) {
      return cb(new AppError(400, 'Cover image must be JPG, PNG, or WebP.', 'INVALID_COVER_TYPE'));
    }
    return cb(null, true);
  }
  return cb(new AppError(400, 'Unexpected file field.', 'INVALID_UPLOAD_FIELD'));
}

export async function handleBookAssetsUpload(req, res, next) {
  try {
    const limits = await getUploadLimits();
    const hardMax = Math.max(limits.maxPdfBytes, limits.maxCoverBytes);
    const uploader = multer({
      storage,
      fileFilter,
      limits: { fileSize: hardMax, files: 2 },
    }).fields([
      { name: 'cover', maxCount: 1 },
      { name: 'pdf', maxCount: 1 },
    ]);

    uploader(req, res, (err) => {
      if (err) {
        return next(err);
      }

      const uploadedCover = req.files?.cover?.[0];
      const uploadedPdf = req.files?.pdf?.[0];

      const cleanupAll = () => {
        for (const f of [uploadedCover, uploadedPdf]) {
          if (f?.path && fs.existsSync(f.path)) {
            try { fs.unlinkSync(f.path); } catch { /* ignore */ }
          }
        }
      };

      if (uploadedCover) {
        if (uploadedCover.size > limits.maxCoverBytes) {
          cleanupAll();
          return next(new AppError(413, `Cover image exceeds ${limits.maxCoverMb} MB limit.`, 'COVER_TOO_LARGE'));
        }
        const detected = detectMagicFileType(uploadedCover.path);
        if (!['jpeg', 'png', 'webp'].includes(detected)) {
          cleanupAll();
          return next(new AppError(400, 'Invalid cover image content. Must be real JPEG, PNG, or WebP.', 'INVALID_COVER_MAGIC'));
        }
      }

      if (uploadedPdf) {
        if (uploadedPdf.size > limits.maxPdfBytes) {
          cleanupAll();
          return next(new AppError(413, `PDF file exceeds ${limits.maxPdfMb} MB limit.`, 'PDF_TOO_LARGE'));
        }
        const detected = detectMagicFileType(uploadedPdf.path);
        if (detected !== 'pdf') {
          cleanupAll();
          return next(new AppError(400, 'Invalid PDF content. Uploaded file does not have a valid %PDF- signature.', 'INVALID_PDF_MAGIC'));
        }
      }

      next();
    });
  } catch (err) {
    next(err);
  }
}
