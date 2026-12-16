import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne } from '../config/db.js';
import { requireCustomerAuth } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { validateBody } from '../middleware/validate.js';
import { resolveCoverUrl } from '../services/storage.js';

const router = Router();

router.get(
  '/library',
  requireCustomerAuth,
  asyncHandler(async (req, res) => {
    const rows = await query(
      `SELECT
         p.id AS purchase_id,
         p.amount_paid_paise,
         p.purchased_at,
         b.id, b.title, b.slug, b.subtitle, b.cover_path, b.pages_count, b.language, b.is_free, b.file_size_bytes,
         a.name AS author_name,
         c.name AS category_name,
         rp.current_page,
         rp.total_pages,
         rp.percentage,
         rp.last_read_at,
         (SELECT COUNT(*) FROM downloads d WHERE d.user_id = p.user_id AND d.book_id = p.book_id) AS download_count,
         (SELECT MAX(d.downloaded_at) FROM downloads d WHERE d.user_id = p.user_id AND d.book_id = p.book_id) AS last_downloaded_at
       FROM purchases p
       JOIN books b ON b.id = p.book_id
       JOIN authors a ON a.id = b.author_id
       JOIN categories c ON c.id = b.category_id
       LEFT JOIN reading_progress rp ON rp.user_id = p.user_id AND rp.book_id = p.book_id
       WHERE p.user_id = ?
       ORDER BY COALESCE(rp.last_read_at, p.purchased_at) DESC`,
      [req.user.id]
    );

    const library = rows.map((r) => ({
      purchase_id: r.purchase_id,
      amount_paid_inr: Number(r.amount_paid_paise || 0) / 100,
      purchased_at: r.purchased_at,
      id: r.id,
      title: r.title,
      slug: r.slug,
      subtitle: r.subtitle,
      cover_url: resolveCoverUrl(r.id, r.cover_path),
      pages_count: Number(r.pages_count || 1),
      language: r.language,
      is_free: Boolean(r.is_free),
      file_size_bytes: Number(r.file_size_bytes || 0),
      author_name: r.author_name,
      category_name: r.category_name,
      current_page: Number(r.current_page || 1),
      total_pages: Number(r.total_pages || r.pages_count || 1),
      percentage: Number(r.percentage || 0),
      last_read_at: r.last_read_at,
      download_count: Number(r.download_count || 0),
      last_downloaded_at: r.last_downloaded_at,
    }));

    const downloaded = library.filter((item) => item.download_count > 0);
    const recentlyOpened = library.filter((item) => item.last_read_at !== null).slice(0, 6);

    res.json({
      success: true,
      data: {
        library,
        downloaded,
        recentlyOpened,
      },
    });
  })
);

const progressSchema = z.object({
  currentPage: z.number().int().min(1),
  totalPages: z.number().int().min(1),
});

router.put(
  '/library/:bookId/progress',
  requireCustomerAuth,
  validateBody(progressSchema),
  asyncHandler(async (req, res) => {
    const bookId = Number(req.params.bookId);
    const book = await queryOne('SELECT id, is_free, pages_count FROM books WHERE id = ?', [bookId]);
    if (!book) {
      throw new AppError(404, 'eBook not found.', 'BOOK_NOT_FOUND');
    }

    if (Number(book.is_free) !== 1) {
      const purchase = await queryOne('SELECT id FROM purchases WHERE user_id = ? AND book_id = ?', [req.user.id, bookId]);
      if (!purchase) {
        throw new AppError(403, 'Purchase required to save reading progress.', 'PURCHASE_REQUIRED');
      }
    }

    const totalPages = Math.max(1, req.body.totalPages);
    const currentPage = Math.min(totalPages, Math.max(1, req.body.currentPage));
    const percentage = Number(((currentPage / totalPages) * 100).toFixed(2));

    await query(
      `INSERT INTO reading_progress (user_id, book_id, current_page, total_pages, percentage, last_read_at)
       VALUES (?, ?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE
         current_page = VALUES(current_page),
         total_pages = VALUES(total_pages),
         percentage = VALUES(percentage),
         last_read_at = NOW()`,
      [req.user.id, bookId, currentPage, totalPages, percentage]
    );

    res.json({
      success: true,
      data: { bookId, current_page: currentPage, total_pages: totalPages, percentage },
    });
  })
);

router.get(
  '/library/:bookId/progress',
  requireCustomerAuth,
  asyncHandler(async (req, res) => {
    const bookId = Number(req.params.bookId);
    const progress = await queryOne(
      'SELECT current_page, total_pages, percentage, last_read_at FROM reading_progress WHERE user_id = ? AND book_id = ?',
      [req.user.id, bookId]
    );
    res.json({
      success: true,
      data: {
        progress: progress || { current_page: 1, total_pages: 1, percentage: 0, last_read_at: null },
      },
    });
  })
);

router.get(
  '/wishlist',
  requireCustomerAuth,
  asyncHandler(async (req, res) => {
    const rows = await query(
      `SELECT w.id AS wishlist_id, w.created_at AS saved_at,
              b.id, b.title, b.slug, b.subtitle, b.cover_path, b.price_inr, b.discount_price_inr, b.is_free,
              b.avg_rating, b.ratings_count, b.pages_count, b.language,
              a.name AS author_name, c.name AS category_name
       FROM wishlists w
       JOIN books b ON b.id = w.book_id
       JOIN authors a ON a.id = b.author_id
       JOIN categories c ON c.id = b.category_id
       WHERE w.user_id = ? AND b.is_published = 1
       ORDER BY w.created_at DESC`,
      [req.user.id]
    );

    const items = rows.map((r) => {
      const effectivePrice =
        Number(r.is_free) === 1
          ? 0
          : r.discount_price_inr !== null && Number(r.discount_price_inr) < Number(r.price_inr)
            ? Number(r.discount_price_inr)
            : Number(r.price_inr);
      return {
        ...r,
        price_inr: Number(r.price_inr),
        discount_price_inr: r.discount_price_inr !== null ? Number(r.discount_price_inr) : null,
        effective_price_inr: effectivePrice,
        is_free: Boolean(r.is_free),
        cover_url: resolveCoverUrl(r.id, r.cover_path),
      };
    });

    res.json({ success: true, data: { wishlist: items } });
  })
);

router.post(
  '/wishlist/:bookId',
  requireCustomerAuth,
  asyncHandler(async (req, res) => {
    const bookId = Number(req.params.bookId);
    const book = await queryOne('SELECT id FROM books WHERE id = ? AND is_published = 1', [bookId]);
    if (!book) {
      throw new AppError(404, 'eBook not found.', 'BOOK_NOT_FOUND');
    }

    const existing = await queryOne('SELECT id FROM wishlists WHERE user_id = ? AND book_id = ?', [req.user.id, bookId]);
    if (existing) {
      await query('DELETE FROM wishlists WHERE id = ?', [existing.id]);
      return res.json({ success: true, data: { wishlisted: false }, message: 'Removed from Wishlist.' });
    }

    await query('INSERT INTO wishlists (user_id, book_id) VALUES (?, ?)', [req.user.id, bookId]);
    res.status(201).json({ success: true, data: { wishlisted: true }, message: 'Saved to Wishlist.' });
  })
);

router.delete(
  '/wishlist/:bookId',
  requireCustomerAuth,
  asyncHandler(async (req, res) => {
    const bookId = Number(req.params.bookId);
    await query('DELETE FROM wishlists WHERE user_id = ? AND book_id = ?', [req.user.id, bookId]);
    res.json({ success: true, data: { wishlisted: false }, message: 'Removed from Wishlist.' });
  })
);

router.get(
  '/orders/my',
  requireCustomerAuth,
  asyncHandler(async (req, res) => {
    const rows = await query(
      `SELECT o.id, o.order_number, o.original_amount_paise, o.discount_amount_paise, o.final_amount_paise,
              o.currency, o.status, o.razorpay_order_id, o.created_at,
              b.id AS book_id, b.title AS book_title, b.slug AS book_slug, b.cover_path,
              p.razorpay_payment_id, p.method AS payment_method, p.status AS payment_status, p.mode AS payment_mode, p.verified_at
       FROM orders o
       JOIN books b ON b.id = o.book_id
       LEFT JOIN payments p ON p.order_id = o.id
       WHERE o.user_id = ?
       ORDER BY o.created_at DESC`,
      [req.user.id]
    );

    const orders = rows.map((r) => ({
      ...r,
      original_amount_inr: Number(r.original_amount_paise) / 100,
      discount_amount_inr: Number(r.discount_amount_paise) / 100,
      final_amount_inr: Number(r.final_amount_paise) / 100,
      cover_url: resolveCoverUrl(r.book_id, r.cover_path),
    }));

    res.json({ success: true, data: { orders } });
  })
);

export default router;
