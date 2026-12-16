import fs from 'node:fs';
import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne, withTransaction } from '../config/db.js';
import { optionalCustomerAuth, requireCustomerAuth } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { validateBody } from '../middleware/validate.js';
import {
  getPresignedDownloadUrl,
  getR2ObjectStream,
  isR2Path,
  resolveCoverUrl,
} from '../services/storage.js';
import { getOrCreatePreviewPdf, resolveUploadPath } from '../utils/helpers.js';

const router = Router();

const BOOK_PUBLIC_SELECT = `
  b.id, b.title, b.slug, b.subtitle, b.description,
  b.author_id, a.name AS author_name, a.slug AS author_slug, a.bio AS author_bio,
  b.category_id, c.name AS category_name, c.slug AS category_slug,
  b.price_inr, b.discount_price_inr, b.is_free,
  b.pages_count, b.language, b.isbn, b.publisher, b.published_year,
  b.cover_path, b.file_size_bytes, b.preview_pages_count,
  b.is_published, b.is_featured, b.is_trending, b.is_bestseller,
  b.avg_rating, b.ratings_count, b.sales_count, b.views_count,
  b.created_at, b.updated_at
`;

function formatBook(row) {
  if (!row) return null;
  const effectivePrice =
    Number(row.is_free) === 1
      ? 0
      : row.discount_price_inr !== null && Number(row.discount_price_inr) < Number(row.price_inr)
        ? Number(row.discount_price_inr)
        : Number(row.price_inr);
  const discountPercent =
    Number(row.is_free) === 0 && Number(row.price_inr) > 0 && effectivePrice < Number(row.price_inr)
      ? Math.round(((Number(row.price_inr) - effectivePrice) / Number(row.price_inr)) * 100)
      : 0;

  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    subtitle: row.subtitle,
    description: row.description,
    author_id: row.author_id,
    author_name: row.author_name,
    author_slug: row.author_slug,
    author_bio: row.author_bio,
    category_id: row.category_id,
    category_name: row.category_name,
    category_slug: row.category_slug,
    price_inr: Number(row.price_inr),
    discount_price_inr: row.discount_price_inr !== null ? Number(row.discount_price_inr) : null,
    effective_price_inr: effectivePrice,
    discount_percent: discountPercent,
    is_free: Boolean(row.is_free),
    pages_count: Number(row.pages_count),
    language: row.language,
    isbn: row.isbn,
    publisher: row.publisher,
    published_year: row.published_year,
    cover_url: resolveCoverUrl(row.id, row.cover_path),
    file_size_bytes: Number(row.file_size_bytes || 0),
    preview_pages_count: Number(row.preview_pages_count || 5),
    is_featured: Boolean(row.is_featured),
    is_trending: Boolean(row.is_trending),
    is_bestseller: Boolean(row.is_bestseller),
    avg_rating: Number(row.avg_rating || 0),
    ratings_count: Number(row.ratings_count || 0),
    sales_count: Number(row.sales_count || 0),
    views_count: Number(row.views_count || 0),
    created_at: row.created_at,
  };
}

export async function streamPdfFile(req, res, storedOrAbsolutePath, { downloadFilename = null } = {}) {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (downloadFilename) {
    const safeName = downloadFilename.replace(/[^a-zA-Z0-9._ -]/g, '_');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}.pdf"`);
  } else {
    res.setHeader('Content-Disposition', 'inline');
  }

  // Cloudflare R2 S3-compatible Range streaming
  if (isR2Path(storedOrAbsolutePath)) {
    try {
      const r2Resp = await getR2ObjectStream(storedOrAbsolutePath, {
        rangeHeader: req.headers.range || null,
      });
      if (r2Resp.ContentRange) {
        res.status(206);
        res.setHeader('Content-Range', r2Resp.ContentRange);
      }
      if (r2Resp.ContentLength !== undefined) {
        res.setHeader('Content-Length', String(r2Resp.ContentLength));
      }
      r2Resp.Body.pipe(res);
      return;
    } catch (err) {
      if (err?.$metadata?.httpStatusCode === 416) {
        return res.status(416).end();
      }
      throw new AppError(404, 'eBook PDF file could not be loaded from cloud storage.', 'PDF_MISSING');
    }
  }

  // Local filesystem Range streaming
  const absolutePath =
    storedOrAbsolutePath && fs.existsSync(storedOrAbsolutePath)
      ? storedOrAbsolutePath
      : resolveUploadPath(storedOrAbsolutePath);

  if (!absolutePath || !fs.existsSync(absolutePath)) {
    throw new AppError(404, 'eBook PDF file could not be found on the server.', 'PDF_MISSING');
  }

  const stat = fs.statSync(absolutePath);
  const fileSize = stat.size;
  const range = req.headers.range;

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;

    if (Number.isNaN(start) || start < 0 || start >= fileSize || end >= fileSize || start > end) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`);
      return res.end();
    }

    const chunkSize = end - start + 1;
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
    res.setHeader('Content-Length', chunkSize);
    fs.createReadStream(absolutePath, { start, end }).pipe(res);
  } else {
    res.setHeader('Content-Length', fileSize);
    fs.createReadStream(absolutePath).pipe(res);
  }
}

router.get(
  '/home',
  optionalCustomerAuth,
  asyncHandler(async (req, res) => {
    const baseFrom = `
      FROM books b
      JOIN authors a ON a.id = b.author_id
      JOIN categories c ON c.id = b.category_id
      WHERE b.is_published = 1
    `;

    const [featured, trending, bestsellers, recent, offers, categories, authors] = await Promise.all([
      query(`SELECT ${BOOK_PUBLIC_SELECT} ${baseFrom} AND b.is_featured = 1 ORDER BY b.sales_count DESC, b.created_at DESC LIMIT 8`),
      query(`SELECT ${BOOK_PUBLIC_SELECT} ${baseFrom} AND b.is_trending = 1 ORDER BY b.views_count DESC, b.created_at DESC LIMIT 8`),
      query(`SELECT ${BOOK_PUBLIC_SELECT} ${baseFrom} AND (b.is_bestseller = 1 OR b.sales_count > 0) ORDER BY b.sales_count DESC LIMIT 8`),
      query(`SELECT ${BOOK_PUBLIC_SELECT} ${baseFrom} ORDER BY b.created_at DESC LIMIT 8`),
      query(
        `SELECT ${BOOK_PUBLIC_SELECT} ${baseFrom} AND b.is_free = 0 AND b.discount_price_inr IS NOT NULL AND b.discount_price_inr < b.price_inr ORDER BY ((b.price_inr - b.discount_price_inr) / b.price_inr) DESC LIMIT 8`
      ),
      query(
        `SELECT c.*, COUNT(b.id) AS books_count
         FROM categories c
         LEFT JOIN books b ON b.category_id = c.id AND b.is_published = 1
         WHERE c.is_active = 1
         GROUP BY c.id
         ORDER BY c.sort_order ASC, c.name ASC`
      ),
      query(
        `SELECT a.*, COUNT(b.id) AS books_count, COALESCE(SUM(b.sales_count), 0) AS total_sales
         FROM authors a
         LEFT JOIN books b ON b.author_id = a.id AND b.is_published = 1
         GROUP BY a.id
         ORDER BY a.is_featured DESC, total_sales DESC
         LIMIT 8`
      ),
    ]);

    let recentlyViewed = [];
    let recommended = [];

    if (req.user) {
      recentlyViewed = await query(
        `SELECT ${BOOK_PUBLIC_SELECT}
         FROM recently_viewed rv
         JOIN books b ON b.id = rv.book_id
         JOIN authors a ON a.id = b.author_id
         JOIN categories c ON c.id = b.category_id
         WHERE rv.user_id = ? AND b.is_published = 1
         ORDER BY rv.viewed_at DESC
         LIMIT 8`,
        [req.user.id]
      );

      recommended = await query(
        `SELECT ${BOOK_PUBLIC_SELECT} ${baseFrom}
           AND b.id NOT IN (SELECT book_id FROM purchases WHERE user_id = ?)
         ORDER BY (
           CASE WHEN b.category_id IN (
             SELECT DISTINCT b2.category_id FROM purchases p2 JOIN books b2 ON b2.id = p2.book_id WHERE p2.user_id = ?
             UNION
             SELECT DISTINCT b3.category_id FROM wishlists w3 JOIN books b3 ON b3.id = w3.book_id WHERE w3.user_id = ?
           ) THEN 1 ELSE 0 END
         ) DESC, b.avg_rating DESC, b.sales_count DESC
         LIMIT 8`,
        [req.user.id, req.user.id, req.user.id]
      );
    } else {
      recommended = await query(
        `SELECT ${BOOK_PUBLIC_SELECT} ${baseFrom} ORDER BY b.avg_rating DESC, b.ratings_count DESC LIMIT 8`
      );
    }

    const activeCoupons = await query(
      `SELECT code, description, discount_type, discount_value, min_order_paise
       FROM coupons
       WHERE is_active = 1
         AND (valid_from IS NULL OR valid_from <= NOW())
         AND (valid_until IS NULL OR valid_until >= NOW())
         AND (usage_limit IS NULL OR used_count < usage_limit)
       ORDER BY created_at DESC
       LIMIT 3`
    );

    res.json({
      success: true,
      data: {
        featured: featured.map(formatBook),
        trending: trending.map(formatBook),
        bestsellers: bestsellers.map(formatBook),
        recent: recent.map(formatBook),
        offers: offers.map(formatBook),
        recommended: recommended.map(formatBook),
        recentlyViewed: recentlyViewed.map(formatBook),
        categories,
        authors,
        activeCoupons,
      },
    });
  })
);

router.get(
  '/categories',
  asyncHandler(async (_req, res) => {
    const rows = await query(
      `SELECT c.*, COUNT(b.id) AS books_count
       FROM categories c
       LEFT JOIN books b ON b.category_id = c.id AND b.is_published = 1
       WHERE c.is_active = 1
       GROUP BY c.id
       ORDER BY c.sort_order ASC, c.name ASC`
    );
    res.json({ success: true, data: { categories: rows } });
  })
);

router.get(
  '/authors',
  asyncHandler(async (_req, res) => {
    const rows = await query(
      `SELECT a.*, COUNT(b.id) AS books_count
       FROM authors a
       LEFT JOIN books b ON b.author_id = a.id AND b.is_published = 1
       GROUP BY a.id
       ORDER BY a.is_featured DESC, a.name ASC`
    );
    res.json({ success: true, data: { authors: rows } });
  })
);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '').trim();
    const category = String(req.query.category || '').trim();
    const author = String(req.query.author || '').trim();
    const priceFilter = String(req.query.price || '').trim();
    const minPrice = req.query.minPrice !== undefined && req.query.minPrice !== '' ? Number(req.query.minPrice) : null;
    const maxPrice = req.query.maxPrice !== undefined && req.query.maxPrice !== '' ? Number(req.query.maxPrice) : null;
    const sort = String(req.query.sort || 'popular');
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(48, Math.max(1, parseInt(String(req.query.limit || '12'), 10) || 12));
    const offset = (page - 1) * limit;

    const where = ['b.is_published = 1'];
    const params = [];

    if (q) {
      const like = `%${q}%`;
      where.push('(b.title LIKE ? OR b.subtitle LIKE ? OR b.description LIKE ? OR a.name LIKE ? OR c.name LIKE ?)');
      params.push(like, like, like, like, like);
    }

    if (category) {
      where.push('(c.slug = ? OR c.id = ?)');
      params.push(category, category);
    }

    if (author) {
      where.push('(a.slug = ? OR a.id = ?)');
      params.push(author, author);
    }

    const effectiveExpr = 'CASE WHEN b.is_free = 1 THEN 0 WHEN b.discount_price_inr IS NOT NULL AND b.discount_price_inr < b.price_inr THEN b.discount_price_inr ELSE b.price_inr END';

    if (priceFilter === 'free') {
      where.push(`(${effectiveExpr}) = 0`);
    } else if (priceFilter === 'under199') {
      where.push(`(${effectiveExpr}) > 0 AND (${effectiveExpr}) <= 199`);
    } else if (priceFilter === '200to499') {
      where.push(`(${effectiveExpr}) >= 200 AND (${effectiveExpr}) <= 499`);
    } else if (priceFilter === '500plus') {
      where.push(`(${effectiveExpr}) >= 500`);
    }

    if (minPrice !== null && Number.isFinite(minPrice)) {
      where.push(`(${effectiveExpr}) >= ?`);
      params.push(minPrice);
    }
    if (maxPrice !== null && Number.isFinite(maxPrice)) {
      where.push(`(${effectiveExpr}) <= ?`);
      params.push(maxPrice);
    }

    let orderBy = 'b.sales_count DESC, b.views_count DESC';
    if (sort === 'newest') orderBy = 'b.created_at DESC';
    else if (sort === 'price_asc') orderBy = `${effectiveExpr} ASC, b.created_at DESC`;
    else if (sort === 'price_desc') orderBy = `${effectiveExpr} DESC, b.created_at DESC`;
    else if (sort === 'rating') orderBy = 'b.avg_rating DESC, b.ratings_count DESC';

    const whereClause = where.join(' AND ');

    const countRow = await queryOne(
      `SELECT COUNT(*) AS total
       FROM books b
       JOIN authors a ON a.id = b.author_id
       JOIN categories c ON c.id = b.category_id
       WHERE ${whereClause}`,
      params
    );
    const total = Number(countRow?.total || 0);

    const rows = await query(
      `SELECT ${BOOK_PUBLIC_SELECT}
       FROM books b
       JOIN authors a ON a.id = b.author_id
       JOIN categories c ON c.id = b.category_id
       WHERE ${whereClause}
       ORDER BY ${orderBy}
       LIMIT ${limit} OFFSET ${offset}`,
      params
    );

    res.json({
      success: true,
      data: {
        books: rows.map(formatBook),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      },
    });
  })
);

router.get(
  '/:id/cover',
  asyncHandler(async (req, res) => {
    const bookId = Number(req.params.id);
    const book = await queryOne('SELECT id, cover_path FROM books WHERE id = ?', [bookId]);
    if (!book || !book.cover_path) {
      throw new AppError(404, 'Cover image not found.', 'COVER_NOT_FOUND');
    }

    res.setHeader('Cache-Control', 'public, max-age=604800');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (isR2Path(book.cover_path)) {
      const r2Resp = await getR2ObjectStream(book.cover_path);
      if (r2Resp.ContentType) res.setHeader('Content-Type', r2Resp.ContentType);
      if (r2Resp.ContentLength !== undefined) res.setHeader('Content-Length', String(r2Resp.ContentLength));
      r2Resp.Body.pipe(res);
      return;
    }

    const abs = resolveUploadPath(book.cover_path);
    if (!abs || !fs.existsSync(abs)) {
      throw new AppError(404, 'Cover image file missing.', 'COVER_NOT_FOUND');
    }
    if (abs.endsWith('.svg')) {
      res.setHeader('Content-Type', 'image/svg+xml');
      res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
    }
    res.sendFile(abs);
  })
);

router.get(
  '/:slugOrId',
  optionalCustomerAuth,
  asyncHandler(async (req, res) => {
    const key = req.params.slugOrId;
    const isNumeric = /^\d+$/.test(key);
    const row = await queryOne(
      `SELECT ${BOOK_PUBLIC_SELECT}
       FROM books b
       JOIN authors a ON a.id = b.author_id
       JOIN categories c ON c.id = b.category_id
       WHERE ${isNumeric ? 'b.id = ?' : 'b.slug = ?'} AND b.is_published = 1`,
      [key]
    );

    if (!row) {
      throw new AppError(404, 'eBook not found.', 'BOOK_NOT_FOUND');
    }

    await query('UPDATE books SET views_count = views_count + 1 WHERE id = ?', [row.id]);
    if (req.user) {
      await query(
        `INSERT INTO recently_viewed (user_id, book_id, viewed_at)
         VALUES (?, ?, NOW())
         ON DUPLICATE KEY UPDATE viewed_at = NOW()`,
        [req.user.id, row.id]
      );
    }

    const reviews = await query(
      `SELECT r.id, r.rating, r.title, r.comment, r.is_verified_purchase, r.created_at,
              u.id AS user_id, u.name AS user_name
       FROM reviews r
       JOIN users u ON u.id = r.user_id
       WHERE r.book_id = ?
       ORDER BY r.created_at DESC
       LIMIT 30`,
      [row.id]
    );

    let isPurchased = false;
    let isWishlisted = false;
    let readingProgress = null;

    if (req.user) {
      const [purchase, wishlist, progress] = await Promise.all([
        queryOne('SELECT id FROM purchases WHERE user_id = ? AND book_id = ?', [req.user.id, row.id]),
        queryOne('SELECT id FROM wishlists WHERE user_id = ? AND book_id = ?', [req.user.id, row.id]),
        queryOne('SELECT current_page, total_pages, percentage, last_read_at FROM reading_progress WHERE user_id = ? AND book_id = ?', [req.user.id, row.id]),
      ]);
      isPurchased = Boolean(purchase);
      isWishlisted = Boolean(wishlist);
      readingProgress = progress;
    }

    const related = await query(
      `SELECT ${BOOK_PUBLIC_SELECT}
       FROM books b
       JOIN authors a ON a.id = b.author_id
       JOIN categories c ON c.id = b.category_id
       WHERE b.is_published = 1 AND b.category_id = ? AND b.id != ?
       ORDER BY b.sales_count DESC
       LIMIT 4`,
      [row.category_id, row.id]
    );

    res.json({
      success: true,
      data: {
        book: formatBook(row),
        reviews,
        isPurchased,
        isWishlisted,
        readingProgress,
        canReadFull: isPurchased || Boolean(row.is_free),
        related: related.map(formatBook),
      },
    });
  })
);

const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().max(150).optional().nullable(),
  comment: z.string().trim().min(3, 'Please write a short review comment').max(2000),
});

router.post(
  '/:id/reviews',
  requireCustomerAuth,
  validateBody(reviewSchema),
  asyncHandler(async (req, res) => {
    const bookId = Number(req.params.id);
    const book = await queryOne('SELECT id FROM books WHERE id = ? AND is_published = 1', [bookId]);
    if (!book) {
      throw new AppError(404, 'eBook not found.', 'BOOK_NOT_FOUND');
    }

    const purchase = await queryOne('SELECT id FROM purchases WHERE user_id = ? AND book_id = ?', [req.user.id, bookId]);
    const isVerified = purchase ? 1 : 0;

    await withTransaction(async (conn) => {
      await conn.execute(
        `INSERT INTO reviews (user_id, book_id, rating, title, comment, is_verified_purchase)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           rating = VALUES(rating),
           title = VALUES(title),
           comment = VALUES(comment),
           is_verified_purchase = GREATEST(is_verified_purchase, VALUES(is_verified_purchase))`,
        [req.user.id, bookId, req.body.rating, req.body.title || null, req.body.comment, isVerified]
      );

      const [statsRows] = await conn.execute(
        'SELECT COALESCE(AVG(rating), 0) AS avg_rating, COUNT(*) AS ratings_count FROM reviews WHERE book_id = ?',
        [bookId]
      );
      const stats = statsRows[0];
      await conn.execute(
        'UPDATE books SET avg_rating = ?, ratings_count = ? WHERE id = ?',
        [Number(stats.avg_rating).toFixed(2), stats.ratings_count, bookId]
      );
    });

    res.status(201).json({
      success: true,
      message: 'Thank you! Your review has been published.',
    });
  })
);

router.get(
  '/:id/preview',
  optionalCustomerAuth,
  asyncHandler(async (req, res) => {
    const bookId = Number(req.params.id);
    const book = await queryOne(
      'SELECT id, pdf_path, is_free, preview_pages_count, is_published FROM books WHERE id = ? AND is_published = 1',
      [bookId]
    );
    if (!book) {
      throw new AppError(404, 'eBook not found.', 'BOOK_NOT_FOUND');
    }

    let isPurchased = false;
    if (req.user) {
      const p = await queryOne('SELECT id FROM purchases WHERE user_id = ? AND book_id = ?', [req.user.id, bookId]);
      isPurchased = Boolean(p);
    }

    if (isPurchased || Number(book.is_free) === 1) {
      return streamPdfFile(req, res, isR2Path(book.pdf_path) ? book.pdf_path : resolveUploadPath(book.pdf_path));
    }

    const previewTarget = await getOrCreatePreviewPdf(book.id, book.pdf_path, book.preview_pages_count || 5);
    return streamPdfFile(req, res, previewTarget);
  })
);

router.get(
  '/:id/read',
  requireCustomerAuth,
  asyncHandler(async (req, res) => {
    const bookId = Number(req.params.id);
    const book = await queryOne(
      'SELECT id, pdf_path, is_free, is_published FROM books WHERE id = ? AND is_published = 1',
      [bookId]
    );
    if (!book) {
      throw new AppError(404, 'eBook not found.', 'BOOK_NOT_FOUND');
    }

    if (Number(book.is_free) !== 1) {
      const purchase = await queryOne('SELECT id FROM purchases WHERE user_id = ? AND book_id = ?', [req.user.id, bookId]);
      if (!purchase) {
        throw new AppError(403, 'Purchase this eBook to unlock the full PDF reader.', 'PURCHASE_REQUIRED');
      }
    }

    const target = isR2Path(book.pdf_path) ? book.pdf_path : resolveUploadPath(book.pdf_path);
    return streamPdfFile(req, res, target);
  })
);

router.get(
  '/:id/download',
  requireCustomerAuth,
  asyncHandler(async (req, res) => {
    const bookId = Number(req.params.id);
    const book = await queryOne(
      'SELECT id, title, slug, pdf_path, is_free, is_published FROM books WHERE id = ? AND is_published = 1',
      [bookId]
    );
    if (!book) {
      throw new AppError(404, 'eBook not found.', 'BOOK_NOT_FOUND');
    }

    if (Number(book.is_free) !== 1) {
      const purchase = await queryOne('SELECT id FROM purchases WHERE user_id = ? AND book_id = ?', [req.user.id, bookId]);
      if (!purchase) {
        throw new AppError(403, 'You must purchase this eBook before downloading.', 'PURCHASE_REQUIRED');
      }
    }

    await query(
      'INSERT INTO downloads (user_id, book_id, ip_address, user_agent) VALUES (?, ?, ?, ?)',
      [req.user.id, bookId, req.ip || null, String(req.headers['user-agent'] || '').slice(0, 500)]
    );

    const target = isR2Path(book.pdf_path) ? book.pdf_path : resolveUploadPath(book.pdf_path);
    return streamPdfFile(req, res, target, { downloadFilename: book.slug || book.title });
  })
);

router.get(
  '/:id/download-link',
  requireCustomerAuth,
  asyncHandler(async (req, res) => {
    const bookId = Number(req.params.id);
    const book = await queryOne(
      'SELECT id, title, slug, pdf_path, is_free, is_published FROM books WHERE id = ? AND is_published = 1',
      [bookId]
    );
    if (!book) {
      throw new AppError(404, 'eBook not found.', 'BOOK_NOT_FOUND');
    }

    if (Number(book.is_free) !== 1) {
      const purchase = await queryOne('SELECT id FROM purchases WHERE user_id = ? AND book_id = ?', [req.user.id, bookId]);
      if (!purchase) {
        throw new AppError(403, 'You must purchase this eBook before downloading.', 'PURCHASE_REQUIRED');
      }
    }

    await query(
      'INSERT INTO downloads (user_id, book_id, ip_address, user_agent) VALUES (?, ?, ?, ?)',
      [req.user.id, bookId, req.ip || null, String(req.headers['user-agent'] || '').slice(0, 500)]
    );

    if (isR2Path(book.pdf_path)) {
      const url = await getPresignedDownloadUrl(book.pdf_path, {
        filename: book.slug || book.title,
        expiresInSeconds: 120,
      });
      return res.json({ success: true, data: { url, expiresInSeconds: 120, storage: 'r2' } });
    }

    res.json({
      success: true,
      data: { url: `/api/books/${book.id}/download`, expiresInSeconds: null, storage: 'local' },
    });
  })
);

export default router;
