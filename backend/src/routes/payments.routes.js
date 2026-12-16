import { Router } from 'express';
import { z } from 'zod';
import { queryOne, withTransaction } from '../config/db.js';
import { getActiveRazorpayConfig } from '../config/env.js';
import {
  createRazorpayClient,
  verifyRazorpayCheckoutSignature,
  verifyRazorpayWebhookSignature,
} from '../config/razorpay.js';
import { requireCustomerAuth } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { validateBody } from '../middleware/validate.js';
import { generateOrderNumber, getEffectivePriceInr, toPaise } from '../utils/helpers.js';

const router = Router();

async function evaluateCoupon(couponCode, originalAmountPaise) {
  if (!couponCode || !couponCode.trim()) {
    return { coupon: null, discountAmountPaise: 0 };
  }
  const code = couponCode.trim().toUpperCase();
  const coupon = await queryOne(
    `SELECT * FROM coupons
     WHERE code = ? AND is_active = 1
       AND (valid_from IS NULL OR valid_from <= NOW())
       AND (valid_until IS NULL OR valid_until >= NOW())`,
    [code]
  );
  if (!coupon) {
    throw new AppError(400, 'Coupon code is invalid or expired.', 'INVALID_COUPON');
  }
  if (coupon.usage_limit !== null && Number(coupon.used_count) >= Number(coupon.usage_limit)) {
    throw new AppError(400, 'Coupon usage limit has been reached.', 'COUPON_EXHAUSTED');
  }
  if (originalAmountPaise < Number(coupon.min_order_paise || 0)) {
    throw new AppError(
      400,
      `Minimum order of ₹${(Number(coupon.min_order_paise) / 100).toFixed(0)} required for this coupon.`,
      'COUPON_MIN_ORDER'
    );
  }

  let discountPaise = 0;
  if (coupon.discount_type === 'percent') {
    discountPaise = Math.round((originalAmountPaise * Number(coupon.discount_value)) / 100);
  } else {
    discountPaise = toPaise(coupon.discount_value);
  }

  if (coupon.max_discount_paise !== null && Number(coupon.max_discount_paise) > 0) {
    discountPaise = Math.min(discountPaise, Number(coupon.max_discount_paise));
  }
  discountPaise = Math.min(discountPaise, originalAmountPaise);

  return { coupon, discountAmountPaise: discountPaise };
}

async function fulfillPaidOrder(conn, { order, paymentId, signature, method, mode, rawPayload }) {
  // Ensure idempotency: if order already paid, do not double-credit sales or purchases
  if (order.status === 'paid') {
    return { alreadyFulfilled: true };
  }

  await conn.execute('UPDATE orders SET status = ?, updated_at = NOW() WHERE id = ?', ['paid', order.id]);

  let paymentRowId = null;
  if (paymentId) {
    const [existingPay] = await conn.execute('SELECT id FROM payments WHERE razorpay_payment_id = ?', [paymentId]);
    if (existingPay.length > 0) {
      paymentRowId = existingPay[0].id;
      await conn.execute(
        `UPDATE payments SET status = 'captured', razorpay_signature = COALESCE(?, razorpay_signature),
         method = COALESCE(?, method), verified_at = NOW() WHERE id = ?`,
        [signature || null, method || null, paymentRowId]
      );
    } else {
      const [payIns] = await conn.execute(
        `INSERT INTO payments
         (order_id, user_id, razorpay_order_id, razorpay_payment_id, razorpay_signature, method, amount_paise, currency, status, mode, raw_payload, verified_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'captured', ?, ?, NOW())`,
        [
          order.id,
          order.user_id,
          order.razorpay_order_id,
          paymentId,
          signature || null,
          method || 'razorpay',
          order.final_amount_paise,
          order.currency || 'INR',
          mode,
          rawPayload ? JSON.stringify(rawPayload) : null,
        ]
      );
      paymentRowId = payIns.insertId;
    }
  }

  const [existingPurchase] = await conn.execute(
    'SELECT id FROM purchases WHERE user_id = ? AND book_id = ?',
    [order.user_id, order.book_id]
  );

  if (existingPurchase.length === 0) {
    await conn.execute(
      `INSERT INTO purchases (user_id, book_id, order_id, payment_id, amount_paid_paise)
       VALUES (?, ?, ?, ?, ?)`,
      [order.user_id, order.book_id, order.id, paymentRowId, order.final_amount_paise]
    );
    await conn.execute('UPDATE books SET sales_count = sales_count + 1 WHERE id = ?', [order.book_id]);
    if (order.coupon_id) {
      await conn.execute('UPDATE coupons SET used_count = used_count + 1 WHERE id = ?', [order.coupon_id]);
    }
  }

  return { alreadyFulfilled: false };
}

const couponPreviewSchema = z.object({
  bookId: z.number().int().positive(),
  couponCode: z.string().trim().min(1).max(50),
});

router.post(
  '/validate-coupon',
  requireCustomerAuth,
  validateBody(couponPreviewSchema),
  asyncHandler(async (req, res) => {
    const book = await queryOne(
      'SELECT id, title, price_inr, discount_price_inr, is_free FROM books WHERE id = ? AND is_published = 1',
      [req.body.bookId]
    );
    if (!book) throw new AppError(404, 'eBook not found.', 'BOOK_NOT_FOUND');

    const effectiveInr = getEffectivePriceInr(book);
    const originalPaise = toPaise(effectiveInr);
    if (originalPaise === 0) {
      throw new AppError(400, 'This eBook is already free.', 'BOOK_IS_FREE');
    }

    const { coupon, discountAmountPaise } = await evaluateCoupon(req.body.couponCode, originalPaise);
    const finalPaise = Math.max(0, originalPaise - discountAmountPaise);

    res.json({
      success: true,
      data: {
        code: coupon.code,
        description: coupon.description,
        original_amount_inr: originalPaise / 100,
        discount_amount_inr: discountAmountPaise / 100,
        final_amount_inr: finalPaise / 100,
      },
    });
  })
);

const createOrderSchema = z.object({
  bookId: z.number().int().positive(),
  couponCode: z.string().trim().max(50).optional().nullable(),
});

router.post(
  '/create-order',
  requireCustomerAuth,
  validateBody(createOrderSchema),
  asyncHandler(async (req, res) => {
    const { bookId, couponCode } = req.body;

    const book = await queryOne(
      'SELECT id, title, slug, price_inr, discount_price_inr, is_free, is_published FROM books WHERE id = ? AND is_published = 1',
      [bookId]
    );
    if (!book) {
      throw new AppError(404, 'eBook not found or unavailable.', 'BOOK_NOT_FOUND');
    }

    const existingPurchase = await queryOne(
      'SELECT id FROM purchases WHERE user_id = ? AND book_id = ?',
      [req.user.id, bookId]
    );
    if (existingPurchase) {
      throw new AppError(409, 'You already own this eBook. Open it from My Library.', 'ALREADY_PURCHASED');
    }

    const effectiveInr = getEffectivePriceInr(book);
    const originalAmountPaise = toPaise(effectiveInr);
    const { coupon, discountAmountPaise } = await evaluateCoupon(couponCode, originalAmountPaise);
    const finalAmountPaise = Math.max(0, originalAmountPaise - discountAmountPaise);

    if (finalAmountPaise === 0) {
      throw new AppError(400, 'This eBook is free. Use free claim instead of paid checkout.', 'FREE_BOOK_USE_CLAIM');
    }

    const rzpConfig = getActiveRazorpayConfig();
    const rzpClient = createRazorpayClient();
    if (!rzpClient || !rzpConfig.isConfigured) {
      throw new AppError(
        503,
        `Razorpay (${rzpConfig.mode.toUpperCase()} mode) credentials are not configured on the server yet.`,
        'RAZORPAY_NOT_CONFIGURED'
      );
    }

    const orderNumber = generateOrderNumber();

    let razorpayOrder;
    try {
      razorpayOrder = await rzpClient.orders.create({
        amount: finalAmountPaise,
        currency: 'INR',
        receipt: orderNumber,
        notes: {
          bookId: String(book.id),
          bookTitle: book.title.slice(0, 100),
          userId: String(req.user.id),
          orderNumber,
        },
      });
    } catch (err) {
      throw new AppError(
        502,
        err?.error?.description || 'Failed to initialize Razorpay order. Verify Razorpay API keys.',
        'RAZORPAY_ORDER_FAILED'
      );
    }

    const orderResult = await withTransaction(async (conn) => {
      const [ins] = await conn.execute(
        `INSERT INTO orders
         (order_number, user_id, book_id, coupon_id, original_amount_paise, discount_amount_paise, final_amount_paise, currency, status, razorpay_order_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'INR', 'created', ?)`,
        [
          orderNumber,
          req.user.id,
          book.id,
          coupon ? coupon.id : null,
          originalAmountPaise,
          discountAmountPaise,
          finalAmountPaise,
          razorpayOrder.id,
        ]
      );
      return ins.insertId;
    });

    res.status(201).json({
      success: true,
      data: {
        orderId: orderResult,
        orderNumber,
        razorpayOrderId: razorpayOrder.id,
        keyId: rzpConfig.keyId,
        mode: rzpConfig.mode,
        amountPaise: finalAmountPaise,
        amountInr: finalAmountPaise / 100,
        currency: 'INR',
        book: {
          id: book.id,
          title: book.title,
        },
        customer: {
          name: req.user.name,
          email: req.user.email,
          phone: req.user.phone || '',
        },
      },
    });
  })
);

const claimFreeSchema = z.object({
  bookId: z.number().int().positive(),
  couponCode: z.string().trim().max(50).optional().nullable(),
});

router.post(
  '/claim-free',
  requireCustomerAuth,
  validateBody(claimFreeSchema),
  asyncHandler(async (req, res) => {
    const { bookId, couponCode } = req.body;
    const book = await queryOne(
      'SELECT id, title, price_inr, discount_price_inr, is_free FROM books WHERE id = ? AND is_published = 1',
      [bookId]
    );
    if (!book) throw new AppError(404, 'eBook not found.', 'BOOK_NOT_FOUND');

    const effectiveInr = getEffectivePriceInr(book);
    const originalPaise = toPaise(effectiveInr);
    const { coupon, discountAmountPaise } = await evaluateCoupon(couponCode, originalPaise);
    const finalPaise = Math.max(0, originalPaise - discountAmountPaise);

    if (finalPaise > 0) {
      throw new AppError(400, 'This eBook requires payment via Razorpay.', 'PAYMENT_REQUIRED');
    }

    const result = await withTransaction(async (conn) => {
      const [existing] = await conn.execute(
        'SELECT id FROM purchases WHERE user_id = ? AND book_id = ? FOR UPDATE',
        [req.user.id, book.id]
      );
      if (existing.length > 0) {
        return { alreadyOwned: true };
      }

      const orderNumber = generateOrderNumber();
      const [orderIns] = await conn.execute(
        `INSERT INTO orders
         (order_number, user_id, book_id, coupon_id, original_amount_paise, discount_amount_paise, final_amount_paise, currency, status)
         VALUES (?, ?, ?, ?, ?, ?, 0, 'INR', 'paid')`,
        [orderNumber, req.user.id, book.id, coupon ? coupon.id : null, originalPaise, discountAmountPaise]
      );

      await conn.execute(
        `INSERT INTO purchases (user_id, book_id, order_id, amount_paid_paise)
         VALUES (?, ?, ?, 0)`,
        [req.user.id, book.id, orderIns.insertId]
      );

      await conn.execute('UPDATE books SET sales_count = sales_count + 1 WHERE id = ?', [book.id]);
      if (coupon) {
        await conn.execute('UPDATE coupons SET used_count = used_count + 1 WHERE id = ?', [coupon.id]);
      }

      return { alreadyOwned: false, orderNumber };
    });

    res.status(201).json({
      success: true,
      message: result.alreadyOwned
        ? 'This eBook is already in your library.'
        : 'eBook added to your library!',
      data: result,
    });
  })
);

const verifySchema = z.object({
  razorpay_order_id: z.string().trim().min(5),
  razorpay_payment_id: z.string().trim().min(5),
  razorpay_signature: z.string().trim().min(10),
});

router.post(
  '/verify',
  requireCustomerAuth,
  validateBody(verifySchema),
  asyncHandler(async (req, res) => {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
    const rzpConfig = getActiveRazorpayConfig();

    const isValidSig = verifyRazorpayCheckoutSignature({
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      razorpaySignature: razorpay_signature,
    });

    if (!isValidSig) {
      throw new AppError(400, 'Payment signature verification failed.', 'INVALID_PAYMENT_SIGNATURE');
    }

    // Confirm with Razorpay Payments API when client is configured
    let paymentDetails = null;
    const rzpClient = createRazorpayClient();
    if (rzpClient) {
      try {
        paymentDetails = await rzpClient.payments.fetch(razorpay_payment_id);
        if (paymentDetails.order_id && paymentDetails.order_id !== razorpay_order_id) {
          throw new AppError(400, 'Payment order mismatch detected.', 'PAYMENT_ORDER_MISMATCH');
        }
        if (!['captured', 'authorized'].includes(paymentDetails.status)) {
          throw new AppError(400, `Payment is not settled (status: ${paymentDetails.status}).`, 'PAYMENT_NOT_CAPTURED');
        }
      } catch (err) {
        if (err instanceof AppError) throw err;
        throw new AppError(502, 'Could not confirm payment status with Razorpay.', 'RAZORPAY_VERIFY_FETCH_ERROR');
      }
    }

    const fulfillment = await withTransaction(async (conn) => {
      const [orders] = await conn.execute(
        'SELECT * FROM orders WHERE razorpay_order_id = ? FOR UPDATE',
        [razorpay_order_id]
      );
      if (orders.length === 0) {
        throw new AppError(404, 'Order record not found.', 'ORDER_NOT_FOUND');
      }
      const order = orders[0];
      if (Number(order.user_id) !== Number(req.user.id)) {
        throw new AppError(403, 'This order does not belong to your account.', 'ORDER_FORBIDDEN');
      }

      if (paymentDetails && Number(paymentDetails.amount) !== Number(order.final_amount_paise)) {
        throw new AppError(400, 'Paid amount does not match order total.', 'AMOUNT_MISMATCH');
      }

      return fulfillPaidOrder(conn, {
        order,
        paymentId: razorpay_payment_id,
        signature: razorpay_signature,
        method: paymentDetails?.method || 'razorpay',
        mode: rzpConfig.mode,
        rawPayload: paymentDetails || req.body,
      });
    });

    res.json({
      success: true,
      message: fulfillment.alreadyFulfilled
        ? 'Payment already verified. Your eBook is unlocked in My Library.'
        : 'Payment verified! Your eBook is now unlocked in My Library.',
      data: {
        razorpay_order_id,
        razorpay_payment_id,
        alreadyFulfilled: fulfillment.alreadyFulfilled,
      },
    });
  })
);

const failureSchema = z.object({
  razorpay_order_id: z.string().trim().min(5),
  razorpay_payment_id: z.string().trim().optional().nullable(),
  reason: z.string().trim().max(500).optional().nullable(),
  cancelled: z.boolean().optional(),
});

router.post(
  '/failure',
  requireCustomerAuth,
  validateBody(failureSchema),
  asyncHandler(async (req, res) => {
    const { razorpay_order_id, razorpay_payment_id, reason, cancelled } = req.body;
    const rzpConfig = getActiveRazorpayConfig();

    await withTransaction(async (conn) => {
      const [orders] = await conn.execute(
        'SELECT * FROM orders WHERE razorpay_order_id = ? AND user_id = ? FOR UPDATE',
        [razorpay_order_id, req.user.id]
      );
      if (orders.length === 0) return;
      const order = orders[0];
      if (order.status === 'paid') return;

      const nextStatus = cancelled ? 'cancelled' : 'failed';
      await conn.execute('UPDATE orders SET status = ?, notes = ? WHERE id = ?', [
        nextStatus,
        reason || (cancelled ? 'Cancelled by customer' : 'Payment failed'),
        order.id,
      ]);

      if (razorpay_payment_id) {
        await conn.execute(
          `INSERT INTO payments
           (order_id, user_id, razorpay_order_id, razorpay_payment_id, amount_paise, currency, status, mode, failure_reason)
           VALUES (?, ?, ?, ?, ?, 'INR', 'failed', ?, ?)
           ON DUPLICATE KEY UPDATE status = 'failed', failure_reason = VALUES(failure_reason)`,
          [order.id, req.user.id, razorpay_order_id, razorpay_payment_id, order.final_amount_paise, rzpConfig.mode, reason || 'Failed']
        );
      }
    });

    res.json({
      success: true,
      message: cancelled ? 'Checkout cancelled.' : 'Payment failure recorded.',
    });
  })
);

export const razorpayWebhookHandler = asyncHandler(async (req, res) => {
  const signature = req.headers['x-razorpay-signature'];
  const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {}));

  const valid = verifyRazorpayWebhookSignature({ rawBody, signature });
  if (!valid) {
    throw new AppError(400, 'Invalid Razorpay webhook signature.', 'INVALID_WEBHOOK_SIGNATURE');
  }

  const event = JSON.parse(rawBody.toString('utf8'));
  const eventType = event.event;
  const paymentEntity = event.payload?.payment?.entity;
  const orderEntity = event.payload?.order?.entity;
  const rzpOrderId = paymentEntity?.order_id || orderEntity?.id;
  const rzpPaymentId = paymentEntity?.id;
  const rzpConfig = getActiveRazorpayConfig();

  if (rzpOrderId && (eventType === 'payment.captured' || eventType === 'order.paid')) {
    await withTransaction(async (conn) => {
      const [orders] = await conn.execute(
        'SELECT * FROM orders WHERE razorpay_order_id = ? FOR UPDATE',
        [rzpOrderId]
      );
      if (orders.length === 0) return;
      await fulfillPaidOrder(conn, {
        order: orders[0],
        paymentId: rzpPaymentId,
        signature: String(signature || ''),
        method: paymentEntity?.method || 'webhook',
        mode: rzpConfig.mode,
        rawPayload: event,
      });
    });
  } else if (rzpOrderId && eventType === 'payment.failed') {
    await withTransaction(async (conn) => {
      const [orders] = await conn.execute(
        'SELECT * FROM orders WHERE razorpay_order_id = ? FOR UPDATE',
        [rzpOrderId]
      );
      if (orders.length === 0 || orders[0].status === 'paid') return;
      await conn.execute('UPDATE orders SET status = ?, notes = ? WHERE id = ?', [
        'failed',
        paymentEntity?.error_description || 'Payment failed via webhook',
        orders[0].id,
      ]);
    });
  }

  res.json({ success: true, received: true });
});

export default router;
