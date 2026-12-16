import path from 'node:path';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { query, queryOne } from '../config/db.js';
import { env, getActiveRazorpayConfig } from '../config/env.js';
import { requireAdminAuth, signAdminToken } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { handleBookAssetsUpload } from '../middleware/upload.js';
import { validateBody } from '../middleware/validate.js';
import {
  deleteStoredAsset,
  isR2Path,
  resolveCoverUrl,
  uploadLocalFileToStorage,
} from '../services/storage.js';
import { getPdfPageCount, resolveUploadPath, safeUnlink, slugify } from '../utils/helpers.js';
import { streamPdfFile } from './books.routes.js';

const router = Router();

const adminLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  skipSuccessfulRequests: true,
  requestWasSuccessful: (_req, res) => res.statusCode < 400 || res.statusCode >= 500,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many admin login attempts. Wait 15 minutes or restart server.', code: 'RATE_LIMITED' },
});

const adminLoginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

router.post(
  '/auth/login',
  adminLoginLimiter,
  validateBody(adminLoginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const admin = await queryOne(
      'SELECT id, name, email, password_hash, role, is_active FROM admins WHERE email = ?',
      [email]
    );
    if (!admin || Number(admin.is_active) !== 1) {
      throw new AppError(401, 'Invalid admin credentials.', 'INVALID_ADMIN_CREDENTIALS');
    }
    const valid = await bcrypt.compare(password, admin.password_hash);
    if (!valid) {
      throw new AppError(401, 'Invalid admin credentials.', 'INVALID_ADMIN_CREDENTIALS');
    }
    await query('UPDATE admins SET last_login_at = NOW() WHERE id = ?', [admin.id]);
    const token = signAdminToken(admin);
    delete admin.password_hash;

    res.json({
      success: true,
      message: 'Admin authenticated.',
      data: { token, admin },
    });
  })
);

// All routes below require Admin Auth
router.use(requireAdminAuth);

router.get(
  '/auth/me',
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: { admin: req.admin } });
  })
);

const adminProfileSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().max(190),
  currentPassword: z.string().optional(),
  newPassword: z.string().min(8).max(100).optional(),
});

router.put(
  '/auth/profile',
  validateBody(adminProfileSchema),
  asyncHandler(async (req, res) => {
    const { name, email, currentPassword, newPassword } = req.body;
    if (newPassword) {
      if (!currentPassword) {
        throw new AppError(400, 'Current password is required to set a new password.', 'CURRENT_PASSWORD_REQUIRED');
      }
      const row = await queryOne('SELECT password_hash FROM admins WHERE id = ?', [req.admin.id]);
      const ok = await bcrypt.compare(currentPassword, row.password_hash);
      if (!ok) throw new AppError(400, 'Current password is incorrect.', 'WRONG_PASSWORD');
      const hash = await bcrypt.hash(newPassword, env.bcryptRounds);
      await query('UPDATE admins SET name = ?, email = ?, password_hash = ? WHERE id = ?', [
        name,
        email,
        hash,
        req.admin.id,
      ]);
    } else {
      await query('UPDATE admins SET name = ?, email = ? WHERE id = ?', [name, email, req.admin.id]);
    }

    const updated = await queryOne('SELECT id, name, email, role, is_active, last_login_at FROM admins WHERE id = ?', [
      req.admin.id,
    ]);
    res.json({ success: true, message: 'Admin profile updated.', data: { admin: updated } });
  })
);

router.get(
  '/dashboard',
  asyncHandler(async (_req, res) => {
    const [countsRow, todayRow, monthlyRows, recentTx, popularBooks] = await Promise.all([
      queryOne(`
        SELECT
          (SELECT COUNT(*) FROM users) AS total_customers,
          (SELECT COUNT(*) FROM books) AS total_books,
          (SELECT COUNT(*) FROM books WHERE is_published = 1) AS published_books,
          (SELECT COUNT(*) FROM purchases) AS total_sales,
          (SELECT COALESCE(SUM(final_amount_paise), 0) FROM orders WHERE status = 'paid') AS total_revenue_paise
      `),
      queryOne(`
        SELECT
          COUNT(*) AS today_orders,
          COALESCE(SUM(CASE WHEN status = 'paid' THEN final_amount_paise ELSE 0 END), 0) AS today_revenue_paise
        FROM orders
        WHERE DATE(created_at) = CURDATE()
      `),
      query(`
        SELECT
          DATE_FORMAT(created_at, '%Y-%m') AS month_key,
          DATE_FORMAT(created_at, '%b %Y') AS month_label,
          COUNT(*) AS orders_count,
          COALESCE(SUM(final_amount_paise), 0) AS revenue_paise
        FROM orders
        WHERE status = 'paid' AND created_at >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH)
        GROUP BY month_key, month_label
        ORDER BY month_key ASC
      `),
      query(`
        SELECT o.id, o.order_number, o.final_amount_paise, o.status, o.razorpay_order_id, o.created_at,
               u.name AS customer_name, u.email AS customer_email,
               b.title AS book_title,
               p.razorpay_payment_id
        FROM orders o
        JOIN users u ON u.id = o.user_id
        JOIN books b ON b.id = o.book_id
        LEFT JOIN payments p ON p.order_id = o.id
        ORDER BY o.created_at DESC
        LIMIT 10
      `),
      query(`
        SELECT b.id, b.title, b.slug, b.cover_path, b.price_inr, b.discount_price_inr, b.is_free,
               b.sales_count, b.views_count, b.avg_rating, a.name AS author_name,
               COALESCE((SELECT SUM(o.final_amount_paise) FROM orders o WHERE o.book_id = b.id AND o.status = 'paid'), 0) AS revenue_paise
        FROM books b
        JOIN authors a ON a.id = b.author_id
        ORDER BY b.sales_count DESC, b.views_count DESC
        LIMIT 6
      `),
    ]);

    const currentMonthRevenuePaise = monthlyRows.length > 0 ? Number(monthlyRows[monthlyRows.length - 1].revenue_paise) : 0;

    res.json({
      success: true,
      data: {
        stats: {
          totalCustomers: Number(countsRow.total_customers || 0),
          totalBooks: Number(countsRow.total_books || 0),
          publishedBooks: Number(countsRow.published_books || 0),
          totalSales: Number(countsRow.total_sales || 0),
          totalRevenueInr: Number(countsRow.total_revenue_paise || 0) / 100,
          todayOrders: Number(todayRow.today_orders || 0),
          todayRevenueInr: Number(todayRow.today_revenue_paise || 0) / 100,
          monthlyRevenueInr: currentMonthRevenuePaise / 100,
        },
        monthlyRevenue: monthlyRows.map((m) => ({
          month: m.month_label,
          orders: Number(m.orders_count),
          revenueInr: Number(m.revenue_paise) / 100,
        })),
        recentTransactions: recentTx.map((tx) => ({
          ...tx,
          amount_inr: Number(tx.final_amount_paise) / 100,
        })),
        popularBooks: popularBooks.map((b) => ({
          ...b,
          cover_url: resolveCoverUrl(b.id, b.cover_path),
          revenue_inr: Number(b.revenue_paise) / 100,
        })),
      },
    });
  })
);

// ----------------------------------------------------------------------------
// Book Management
// ----------------------------------------------------------------------------
router.get(
  '/books',
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '').trim();
    const where = q ? 'WHERE (b.title LIKE ? OR a.name LIKE ? OR c.name LIKE ?)' : '';
    const params = q ? [`%${q}%`, `%${q}%`, `%${q}%`] : [];

    const rows = await query(
      `SELECT b.*, a.name AS author_name, c.name AS category_name
       FROM books b
       JOIN authors a ON a.id = b.author_id
       JOIN categories c ON c.id = b.category_id
       ${where}
       ORDER BY b.created_at DESC`,
      params
    );

    const books = rows.map((b) => ({
      ...b,
      price_inr: Number(b.price_inr),
      discount_price_inr: b.discount_price_inr !== null ? Number(b.discount_price_inr) : null,
      is_free: Boolean(b.is_free),
      is_published: Boolean(b.is_published),
      is_featured: Boolean(b.is_featured),
      is_trending: Boolean(b.is_trending),
      is_bestseller: Boolean(b.is_bestseller),
      cover_url: resolveCoverUrl(b.id, b.cover_path),
    }));

    res.json({ success: true, data: { books } });
  })
);

function parseBoolFlag(val, fallback = 0) {
  if (val === undefined || val === null || val === '') return fallback;
  return val === true || val === 'true' || val === '1' || val === 1 ? 1 : 0;
}

async function generateUniqueBookSlug(title, excludeBookId = null) {
  const base = slugify(title);
  let candidate = base;
  let counter = 1;
  while (true) {
    const existing = await queryOne(
      excludeBookId ? 'SELECT id FROM books WHERE slug = ? AND id != ?' : 'SELECT id FROM books WHERE slug = ?',
      excludeBookId ? [candidate, excludeBookId] : [candidate]
    );
    if (!existing) return candidate;
    counter += 1;
    candidate = `${base}-${counter}`;
  }
}

router.post(
  '/books',
  handleBookAssetsUpload,
  asyncHandler(async (req, res) => {
    const pdfFile = req.files?.pdf?.[0];
    const coverFile = req.files?.cover?.[0];

    const cleanupOnError = () => {
      if (pdfFile) safeUnlink(`uploads/books/${path.basename(pdfFile.path)}`);
      if (coverFile) safeUnlink(`uploads/covers/${path.basename(coverFile.path)}`);
    };

    try {
      const title = String(req.body.title || '').trim();
      const description = String(req.body.description || '').trim();
      const authorId = Number(req.body.author_id);
      const categoryId = Number(req.body.category_id);

      if (!title || title.length < 2) {
        throw new AppError(400, 'Book title is required (minimum 2 characters).', 'TITLE_REQUIRED');
      }
      if (!description || description.length < 10) {
        throw new AppError(400, 'Book description is required (minimum 10 characters).', 'DESCRIPTION_REQUIRED');
      }
      if (!authorId || !categoryId) {
        throw new AppError(400, 'Both author and category are required.', 'AUTHOR_CATEGORY_REQUIRED');
      }
      if (!pdfFile) {
        throw new AppError(400, 'Please upload a valid eBook PDF file.', 'PDF_REQUIRED');
      }

      const [author, category] = await Promise.all([
        queryOne('SELECT id FROM authors WHERE id = ?', [authorId]),
        queryOne('SELECT id FROM categories WHERE id = ?', [categoryId]),
      ]);
      if (!author) throw new AppError(400, 'Selected author does not exist.', 'INVALID_AUTHOR');
      if (!category) throw new AppError(400, 'Selected category does not exist.', 'INVALID_CATEGORY');

      const isFree = parseBoolFlag(req.body.is_free, 0);
      const priceInr = isFree ? 0 : Math.max(0, Number(req.body.price_inr || 0));
      const rawDiscount = req.body.discount_price_inr;
      const discountPriceInr =
        !isFree && rawDiscount !== undefined && rawDiscount !== '' && rawDiscount !== null
          ? Math.max(0, Number(rawDiscount))
          : null;

      if (discountPriceInr !== null && discountPriceInr >= priceInr) {
        throw new AppError(400, 'Discount price must be lower than regular price.', 'INVALID_DISCOUNT_PRICE');
      }

      const detectedPages = await getPdfPageCount(pdfFile.path);
      const pagesCount = detectedPages || Math.max(1, Number(req.body.pages_count || 1));
      const previewPagesCount = Math.max(1, Number(req.body.preview_pages_count || 5));
      const slug = await generateUniqueBookSlug(title);

      const pdfRelPath = await uploadLocalFileToStorage({
        localAbsolutePath: pdfFile.path,
        folder: 'books',
        filename: path.basename(pdfFile.path),
        contentType: 'application/pdf',
      });
      const coverRelPath = coverFile
        ? await uploadLocalFileToStorage({
            localAbsolutePath: coverFile.path,
            folder: 'covers',
            filename: path.basename(coverFile.path),
            contentType: coverFile.mimetype || 'image/png',
          })
        : null;

      const result = await query(
        `INSERT INTO books (
           title, slug, subtitle, description, author_id, category_id,
           price_inr, discount_price_inr, is_free, pages_count, language, isbn, publisher, published_year,
           cover_path, pdf_path, file_size_bytes, preview_pages_count,
           is_published, is_featured, is_trending, is_bestseller, created_by_admin_id
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          title,
          slug,
          req.body.subtitle ? String(req.body.subtitle).trim() : null,
          description,
          authorId,
          categoryId,
          priceInr,
          discountPriceInr,
          isFree,
          pagesCount,
          String(req.body.language || 'English').trim(),
          req.body.isbn ? String(req.body.isbn).trim() : null,
          req.body.publisher ? String(req.body.publisher).trim() : 'E-BOOKS Digital Press',
          req.body.published_year ? Number(req.body.published_year) : new Date().getFullYear(),
          coverRelPath,
          pdfRelPath,
          pdfFile.size,
          previewPagesCount,
          parseBoolFlag(req.body.is_published, 1),
          parseBoolFlag(req.body.is_featured, 0),
          parseBoolFlag(req.body.is_trending, 0),
          parseBoolFlag(req.body.is_bestseller, 0),
          req.admin.id,
        ]
      );

      const created = await queryOne('SELECT * FROM books WHERE id = ?', [result.insertId]);
      res.status(201).json({
        success: true,
        message: 'eBook uploaded and saved successfully.',
        data: {
          book: {
            ...created,
            cover_url: resolveCoverUrl(created.id, created.cover_path),
          },
        },
      });
    } catch (err) {
      cleanupOnError();
      throw err;
    }
  })
);

router.put(
  '/books/:id',
  handleBookAssetsUpload,
  asyncHandler(async (req, res) => {
    const bookId = Number(req.params.id);
    const existing = await queryOne('SELECT * FROM books WHERE id = ?', [bookId]);
    const pdfFile = req.files?.pdf?.[0];
    const coverFile = req.files?.cover?.[0];

    const cleanupNew = () => {
      if (pdfFile) safeUnlink(`uploads/books/${path.basename(pdfFile.path)}`);
      if (coverFile) safeUnlink(`uploads/covers/${path.basename(coverFile.path)}`);
    };

    if (!existing) {
      cleanupNew();
      throw new AppError(404, 'Book not found.', 'BOOK_NOT_FOUND');
    }

    try {
      const title = req.body.title !== undefined ? String(req.body.title).trim() : existing.title;
      const description = req.body.description !== undefined ? String(req.body.description).trim() : existing.description;
      const authorId = req.body.author_id !== undefined ? Number(req.body.author_id) : existing.author_id;
      const categoryId = req.body.category_id !== undefined ? Number(req.body.category_id) : existing.category_id;
      const isFree = req.body.is_free !== undefined ? parseBoolFlag(req.body.is_free) : Number(existing.is_free);
      const priceInr = isFree ? 0 : req.body.price_inr !== undefined ? Math.max(0, Number(req.body.price_inr)) : Number(existing.price_inr);
      let discountPriceInr = existing.discount_price_inr;
      if (req.body.discount_price_inr !== undefined) {
        discountPriceInr =
          !isFree && req.body.discount_price_inr !== '' && req.body.discount_price_inr !== null
            ? Math.max(0, Number(req.body.discount_price_inr))
            : null;
      }
      if (isFree) discountPriceInr = null;

      if (discountPriceInr !== null && discountPriceInr >= priceInr) {
        throw new AppError(400, 'Discount price must be lower than regular price.', 'INVALID_DISCOUNT_PRICE');
      }

      let pdfPath = existing.pdf_path;
      let fileSizeBytes = existing.file_size_bytes;
      let pagesCount = existing.pages_count;
      if (pdfFile) {
        fileSizeBytes = pdfFile.size;
        pagesCount = (await getPdfPageCount(pdfFile.path)) || pagesCount;
        pdfPath = await uploadLocalFileToStorage({
          localAbsolutePath: pdfFile.path,
          folder: 'books',
          filename: path.basename(pdfFile.path),
          contentType: 'application/pdf',
        });
      } else if (req.body.pages_count) {
        pagesCount = Math.max(1, Number(req.body.pages_count));
      }

      let coverPath = existing.cover_path;
      if (coverFile) {
        coverPath = await uploadLocalFileToStorage({
          localAbsolutePath: coverFile.path,
          folder: 'covers',
          filename: path.basename(coverFile.path),
          contentType: coverFile.mimetype || 'image/png',
        });
      }

      const slug = title !== existing.title ? await generateUniqueBookSlug(title, bookId) : existing.slug;

      await query(
        `UPDATE books SET
           title = ?, slug = ?, subtitle = ?, description = ?,
           author_id = ?, category_id = ?,
           price_inr = ?, discount_price_inr = ?, is_free = ?,
           pages_count = ?, language = ?, isbn = ?, publisher = ?, published_year = ?,
           cover_path = ?, pdf_path = ?, file_size_bytes = ?, preview_pages_count = ?,
           is_published = ?, is_featured = ?, is_trending = ?, is_bestseller = ?
         WHERE id = ?`,
        [
          title,
          slug,
          req.body.subtitle !== undefined ? String(req.body.subtitle).trim() || null : existing.subtitle,
          description,
          authorId,
          categoryId,
          priceInr,
          discountPriceInr,
          isFree,
          pagesCount,
          req.body.language !== undefined ? String(req.body.language).trim() : existing.language,
          req.body.isbn !== undefined ? String(req.body.isbn).trim() || null : existing.isbn,
          req.body.publisher !== undefined ? String(req.body.publisher).trim() : existing.publisher,
          req.body.published_year !== undefined ? Number(req.body.published_year) : existing.published_year,
          coverPath,
          pdfPath,
          fileSizeBytes,
          req.body.preview_pages_count !== undefined ? Math.max(1, Number(req.body.preview_pages_count)) : existing.preview_pages_count,
          parseBoolFlag(req.body.is_published, Number(existing.is_published)),
          parseBoolFlag(req.body.is_featured, Number(existing.is_featured)),
          parseBoolFlag(req.body.is_trending, Number(existing.is_trending)),
          parseBoolFlag(req.body.is_bestseller, Number(existing.is_bestseller)),
          bookId,
        ]
      );

      // Remove old replaced files only after DB commit succeeds
      if (pdfFile && existing.pdf_path !== pdfPath) await deleteStoredAsset(existing.pdf_path);
      if (coverFile && existing.cover_path && existing.cover_path !== coverPath) await deleteStoredAsset(existing.cover_path);

      const updated = await queryOne('SELECT * FROM books WHERE id = ?', [bookId]);
      res.json({
        success: true,
        message: 'eBook updated successfully.',
        data: {
          book: {
            ...updated,
            cover_url: resolveCoverUrl(updated.id, updated.cover_path),
          },
        },
      });
    } catch (err) {
      cleanupNew();
      throw err;
    }
  })
);

router.patch(
  '/books/:id/publish',
  asyncHandler(async (req, res) => {
    const bookId = Number(req.params.id);
    const book = await queryOne('SELECT id, is_published FROM books WHERE id = ?', [bookId]);
    if (!book) throw new AppError(404, 'Book not found.', 'BOOK_NOT_FOUND');

    const nextPublished =
      req.body?.is_published !== undefined ? (req.body.is_published ? 1 : 0) : Number(book.is_published) === 1 ? 0 : 1;

    await query('UPDATE books SET is_published = ? WHERE id = ?', [nextPublished, bookId]);
    res.json({
      success: true,
      message: nextPublished ? 'Book published to storefront.' : 'Book unpublished from storefront.',
      data: { id: bookId, is_published: Boolean(nextPublished) },
    });
  })
);

router.delete(
  '/books/:id',
  asyncHandler(async (req, res) => {
    const bookId = Number(req.params.id);
    const book = await queryOne('SELECT id, pdf_path, cover_path FROM books WHERE id = ?', [bookId]);
    if (!book) throw new AppError(404, 'Book not found.', 'BOOK_NOT_FOUND');

    const purchaseCount = await queryOne('SELECT COUNT(*) AS cnt FROM purchases WHERE book_id = ?', [bookId]);
    if (Number(purchaseCount?.cnt || 0) > 0) {
      throw new AppError(
        409,
        'Cannot delete an eBook that customers have already purchased. Unpublish it instead.',
        'BOOK_HAS_PURCHASES'
      );
    }

    await query('DELETE FROM books WHERE id = ?', [bookId]);
    await deleteStoredAsset(book.pdf_path);
    if (book.cover_path) await deleteStoredAsset(book.cover_path);

    res.json({ success: true, message: 'Book deleted.' });
  })
);

router.get(
  '/books/:id/preview',
  asyncHandler(async (req, res) => {
    const bookId = Number(req.params.id);
    const book = await queryOne('SELECT id, pdf_path FROM books WHERE id = ?', [bookId]);
    if (!book) throw new AppError(404, 'Book not found.', 'BOOK_NOT_FOUND');
    const target = isR2Path(book.pdf_path) ? book.pdf_path : resolveUploadPath(book.pdf_path);
    return streamPdfFile(req, res, target);
  })
);

// ----------------------------------------------------------------------------
// Categories Management
// ----------------------------------------------------------------------------
const categorySchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(500).optional().nullable(),
  icon: z.string().trim().max(60).optional(),
  sort_order: z.number().int().optional(),
  is_active: z.boolean().optional(),
});

router.get(
  '/categories',
  asyncHandler(async (_req, res) => {
    const rows = await query(
      `SELECT c.*, COUNT(b.id) AS books_count
       FROM categories c
       LEFT JOIN books b ON b.category_id = c.id
       GROUP BY c.id
       ORDER BY c.sort_order ASC, c.name ASC`
    );
    res.json({ success: true, data: { categories: rows } });
  })
);

router.post(
  '/categories',
  validateBody(categorySchema),
  asyncHandler(async (req, res) => {
    const slug = slugify(req.body.name);
    const result = await query(
      'INSERT INTO categories (name, slug, description, icon, sort_order, is_active) VALUES (?, ?, ?, ?, ?, ?)',
      [
        req.body.name,
        slug,
        req.body.description || null,
        req.body.icon || 'BookOpen',
        req.body.sort_order ?? 0,
        req.body.is_active === false ? 0 : 1,
      ]
    );
    const created = await queryOne('SELECT * FROM categories WHERE id = ?', [result.insertId]);
    res.status(201).json({ success: true, message: 'Category created.', data: { category: created } });
  })
);

router.put(
  '/categories/:id',
  validateBody(categorySchema),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const slug = slugify(req.body.name);
    await query(
      'UPDATE categories SET name = ?, slug = ?, description = ?, icon = ?, sort_order = ?, is_active = ? WHERE id = ?',
      [
        req.body.name,
        slug,
        req.body.description || null,
        req.body.icon || 'BookOpen',
        req.body.sort_order ?? 0,
        req.body.is_active === false ? 0 : 1,
        id,
      ]
    );
    const updated = await queryOne('SELECT * FROM categories WHERE id = ?', [id]);
    res.json({ success: true, message: 'Category updated.', data: { category: updated } });
  })
);

router.delete(
  '/categories/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const used = await queryOne('SELECT COUNT(*) AS cnt FROM books WHERE category_id = ?', [id]);
    if (Number(used?.cnt || 0) > 0) {
      throw new AppError(409, 'Category has assigned books. Reassign them before deleting.', 'CATEGORY_IN_USE');
    }
    await query('DELETE FROM categories WHERE id = ?', [id]);
    res.json({ success: true, message: 'Category deleted.' });
  })
);

// ----------------------------------------------------------------------------
// Authors Management
// ----------------------------------------------------------------------------
const authorSchema = z.object({
  name: z.string().trim().min(2).max(150),
  bio: z.string().trim().max(3000).optional().nullable(),
  website: z.string().trim().max(300).optional().nullable(),
  is_featured: z.boolean().optional(),
});

router.get(
  '/authors',
  asyncHandler(async (_req, res) => {
    const rows = await query(
      `SELECT a.*, COUNT(b.id) AS books_count
       FROM authors a
       LEFT JOIN books b ON b.author_id = a.id
       GROUP BY a.id
       ORDER BY a.name ASC`
    );
    res.json({ success: true, data: { authors: rows } });
  })
);

router.post(
  '/authors',
  validateBody(authorSchema),
  asyncHandler(async (req, res) => {
    const baseSlug = slugify(req.body.name);
    const existing = await queryOne('SELECT id FROM authors WHERE slug = ?', [baseSlug]);
    const slug = existing ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;

    const result = await query(
      'INSERT INTO authors (name, slug, bio, website, is_featured) VALUES (?, ?, ?, ?, ?)',
      [req.body.name, slug, req.body.bio || null, req.body.website || null, req.body.is_featured ? 1 : 0]
    );
    const created = await queryOne('SELECT * FROM authors WHERE id = ?', [result.insertId]);
    res.status(201).json({ success: true, message: 'Author created.', data: { author: created } });
  })
);

router.put(
  '/authors/:id',
  validateBody(authorSchema),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    await query('UPDATE authors SET name = ?, bio = ?, website = ?, is_featured = ? WHERE id = ?', [
      req.body.name,
      req.body.bio || null,
      req.body.website || null,
      req.body.is_featured ? 1 : 0,
      id,
    ]);
    const updated = await queryOne('SELECT * FROM authors WHERE id = ?', [id]);
    res.json({ success: true, message: 'Author updated.', data: { author: updated } });
  })
);

router.delete(
  '/authors/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const used = await queryOne('SELECT COUNT(*) AS cnt FROM books WHERE author_id = ?', [id]);
    if (Number(used?.cnt || 0) > 0) {
      throw new AppError(409, 'Author has assigned books. Reassign them before deleting.', 'AUTHOR_IN_USE');
    }
    await query('DELETE FROM authors WHERE id = ?', [id]);
    res.json({ success: true, message: 'Author deleted.' });
  })
);

// ----------------------------------------------------------------------------
// Order Management
// ----------------------------------------------------------------------------
router.get(
  '/orders',
  asyncHandler(async (req, res) => {
    const status = String(req.query.status || '').trim();
    const q = String(req.query.q || '').trim();
    const where = [];
    const params = [];

    if (status) {
      where.push('o.status = ?');
      params.push(status);
    }
    if (q) {
      const like = `%${q}%`;
      where.push('(o.order_number LIKE ? OR o.razorpay_order_id LIKE ? OR u.name LIKE ? OR u.email LIKE ? OR b.title LIKE ?)');
      params.push(like, like, like, like, like);
    }

    const whereClause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rows = await query(
      `SELECT o.id, o.order_number, o.original_amount_paise, o.discount_amount_paise, o.final_amount_paise,
              o.currency, o.status, o.razorpay_order_id, o.notes, o.created_at,
              u.id AS customer_id, u.name AS customer_name, u.email AS customer_email,
              b.id AS book_id, b.title AS book_title,
              p.razorpay_payment_id, p.method AS payment_method, p.status AS payment_status, p.mode AS payment_mode
       FROM orders o
       JOIN users u ON u.id = o.user_id
       JOIN books b ON b.id = o.book_id
       LEFT JOIN payments p ON p.order_id = o.id
       ${whereClause}
       ORDER BY o.created_at DESC
       LIMIT 200`,
      params
    );

    res.json({
      success: true,
      data: {
        orders: rows.map((r) => ({
          ...r,
          amount_inr: Number(r.final_amount_paise) / 100,
        })),
      },
    });
  })
);

// ----------------------------------------------------------------------------
// Customer Management
// ----------------------------------------------------------------------------
router.get(
  '/customers',
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '').trim();
    const where = q ? 'WHERE (u.name LIKE ? OR u.email LIKE ?)' : '';
    const params = q ? [`%${q}%`, `%${q}%`] : [];

    const rows = await query(
      `SELECT u.id, u.name, u.email, u.phone, u.status, u.suspended_reason, u.last_login_at, u.created_at,
              COUNT(DISTINCT p.id) AS purchases_count,
              COALESCE(SUM(p.amount_paid_paise), 0) AS total_spent_paise
       FROM users u
       LEFT JOIN purchases p ON p.user_id = u.id
       ${where}
       GROUP BY u.id
       ORDER BY u.created_at DESC`,
      params
    );

    res.json({
      success: true,
      data: {
        customers: rows.map((c) => ({
          ...c,
          purchases_count: Number(c.purchases_count || 0),
          total_spent_inr: Number(c.total_spent_paise || 0) / 100,
        })),
      },
    });
  })
);

router.get(
  '/customers/:id/purchases',
  asyncHandler(async (req, res) => {
    const customerId = Number(req.params.id);
    const customer = await queryOne(
      'SELECT id, name, email, phone, status, suspended_reason, created_at FROM users WHERE id = ?',
      [customerId]
    );
    if (!customer) throw new AppError(404, 'Customer not found.', 'CUSTOMER_NOT_FOUND');

    const purchases = await query(
      `SELECT p.id, p.amount_paid_paise, p.purchased_at,
              b.id AS book_id, b.title, b.slug,
              o.order_number, o.razorpay_order_id,
              pay.razorpay_payment_id
       FROM purchases p
       JOIN books b ON b.id = p.book_id
       LEFT JOIN orders o ON o.id = p.order_id
       LEFT JOIN payments pay ON pay.id = p.payment_id
       WHERE p.user_id = ?
       ORDER BY p.purchased_at DESC`,
      [customerId]
    );

    res.json({
      success: true,
      data: {
        customer,
        purchases: purchases.map((p) => ({
          ...p,
          amount_paid_inr: Number(p.amount_paid_paise) / 100,
        })),
      },
    });
  })
);

const customerStatusSchema = z.object({
  status: z.enum(['active', 'suspended']),
  suspended_reason: z.string().trim().max(255).optional().nullable(),
});

router.patch(
  '/customers/:id/status',
  validateBody(customerStatusSchema),
  asyncHandler(async (req, res) => {
    const customerId = Number(req.params.id);
    await query('UPDATE users SET status = ?, suspended_reason = ? WHERE id = ?', [
      req.body.status,
      req.body.status === 'suspended' ? req.body.suspended_reason || 'Suspended by administrator' : null,
      customerId,
    ]);
    const updated = await queryOne('SELECT id, name, email, status, suspended_reason FROM users WHERE id = ?', [
      customerId,
    ]);
    res.json({
      success: true,
      message: `Customer account ${req.body.status === 'suspended' ? 'suspended' : 'reactivated'}.`,
      data: { customer: updated },
    });
  })
);

// ----------------------------------------------------------------------------
// Coupons Management
// ----------------------------------------------------------------------------
const couponSchema = z.object({
  code: z.string().trim().min(2).max(50).transform((s) => s.toUpperCase()),
  description: z.string().trim().max(255).optional().nullable(),
  discount_type: z.enum(['percent', 'flat']),
  discount_value: z.number().positive(),
  min_order_inr: z.number().min(0).optional(),
  max_discount_inr: z.number().positive().optional().nullable(),
  usage_limit: z.number().int().positive().optional().nullable(),
  is_active: z.boolean().optional(),
});

router.get(
  '/coupons',
  asyncHandler(async (_req, res) => {
    const rows = await query('SELECT * FROM coupons ORDER BY created_at DESC');
    res.json({
      success: true,
      data: {
        coupons: rows.map((c) => ({
          ...c,
          min_order_inr: Number(c.min_order_paise || 0) / 100,
          max_discount_inr: c.max_discount_paise ? Number(c.max_discount_paise) / 100 : null,
          is_active: Boolean(c.is_active),
        })),
      },
    });
  })
);

router.post(
  '/coupons',
  validateBody(couponSchema),
  asyncHandler(async (req, res) => {
    const result = await query(
      `INSERT INTO coupons (code, description, discount_type, discount_value, min_order_paise, max_discount_paise, usage_limit, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.body.code,
        req.body.description || null,
        req.body.discount_type,
        req.body.discount_value,
        Math.round((req.body.min_order_inr || 0) * 100),
        req.body.max_discount_inr ? Math.round(req.body.max_discount_inr * 100) : null,
        req.body.usage_limit || null,
        req.body.is_active === false ? 0 : 1,
      ]
    );
    const created = await queryOne('SELECT * FROM coupons WHERE id = ?', [result.insertId]);
    res.status(201).json({ success: true, message: 'Coupon created.', data: { coupon: created } });
  })
);

router.delete(
  '/coupons/:id',
  asyncHandler(async (req, res) => {
    await query('DELETE FROM coupons WHERE id = ?', [Number(req.params.id)]);
    res.json({ success: true, message: 'Coupon deleted.' });
  })
);

// ----------------------------------------------------------------------------
// Settings Management
// ----------------------------------------------------------------------------
router.get(
  '/settings',
  asyncHandler(async (_req, res) => {
    const rows = await query('SELECT * FROM settings ORDER BY setting_group, setting_key');
    const settings = {};
    for (const r of rows) {
      settings[r.setting_key] = r.setting_value;
    }
    const rzp = getActiveRazorpayConfig();
    res.json({
      success: true,
      data: {
        settings,
        razorpayStatus: {
          mode: rzp.mode,
          keyIdPreview: rzp.keyId ? `${rzp.keyId.slice(0, 12)}...` : 'Not configured',
          isConfigured: rzp.isConfigured,
        },
      },
    });
  })
);

const settingsUpdateSchema = z.record(z.string(), z.union([z.string(), z.number(), z.boolean()]));

router.put(
  '/settings',
  validateBody(settingsUpdateSchema),
  asyncHandler(async (req, res) => {
    const allowedKeys = new Set([
      'store_name',
      'store_tagline',
      'support_email',
      'support_phone',
      'currency_code',
      'currency_symbol',
      'default_preview_pages',
      'maintenance_mode',
      'hero_banner_badge',
      'max_pdf_size_mb',
      'max_cover_size_mb',
    ]);

    for (const [key, value] of Object.entries(req.body)) {
      if (!allowedKeys.has(key)) continue;
      await query(
        `INSERT INTO settings (setting_key, setting_value)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
        [key, String(value)]
      );
    }

    res.json({ success: true, message: 'Settings saved.' });
  })
);

export default router;
