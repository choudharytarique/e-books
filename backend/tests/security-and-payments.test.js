import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import { ROOT_DIR } from '../src/config/env.js';
import {
  verifyRazorpayCheckoutSignature,
  verifyRazorpayWebhookSignature,
} from '../src/config/razorpay.js';
import { signCustomerToken } from '../src/middleware/auth.js';
import { detectMagicFileType } from '../src/middleware/upload.js';
import { isR2Path, resolveCoverUrl, toR2Key } from '../src/services/storage.js';
import {
  getEffectivePriceInr,
  getOrCreatePreviewPdf,
  getPdfPageCount,
  resolveUploadPath,
  toPaise,
} from '../src/utils/helpers.js';

describe('BOOKORA Security, Payments & PDF Processing Unit Tests', () => {
  it('verifies Razorpay checkout HMAC-SHA256 signatures strictly', () => {
    const secret = 'test_rzp_secret_12345';
    const orderId = 'order_Test123456';
    const paymentId = 'pay_Test987654';
    const validSig = crypto
      .createHmac('sha256', secret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    assert.equal(
      verifyRazorpayCheckoutSignature({
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: validSig,
        secretOverride: secret,
      }),
      true
    );

    assert.equal(
      verifyRazorpayCheckoutSignature({
        razorpayOrderId: orderId,
        razorpayPaymentId: 'pay_Tampered',
        razorpaySignature: validSig,
        secretOverride: secret,
      }),
      false
    );

    assert.equal(
      verifyRazorpayCheckoutSignature({
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: 'invalid_short',
        secretOverride: secret,
      }),
      false
    );
  });

  it('verifies Razorpay webhook HMAC-SHA256 signatures on raw body', () => {
    const secret = 'webhook_secret_xyz';
    const rawBody = Buffer.from(JSON.stringify({ event: 'payment.captured', payload: {} }), 'utf8');
    const validSig = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

    assert.equal(verifyRazorpayWebhookSignature({ rawBody, signature: validSig, secretOverride: secret }), true);
    assert.equal(
      verifyRazorpayWebhookSignature({
        rawBody: Buffer.from('{"event":"tampered"}'),
        signature: validSig,
        secretOverride: secret,
      }),
      false
    );
  });

  it('detects magic bytes and rejects spoofed PDF/image files', () => {
    const tmpDir = path.join(ROOT_DIR, 'uploads', 'books');
    fs.mkdirSync(tmpDir, { recursive: true });
    const fakePdfPath = path.join(tmpDir, '__test_fake_pdf.pdf');
    fs.writeFileSync(fakePdfPath, '<script>alert(1)</script>');

    try {
      assert.equal(detectMagicFileType(fakePdfPath), null);
      const realSamplePdf = path.join(tmpDir, 'sample-neural-systems.pdf');
      if (fs.existsSync(realSamplePdf)) {
        assert.equal(detectMagicFileType(realSamplePdf), 'pdf');
      }
    } finally {
      if (fs.existsSync(fakePdfPath)) fs.unlinkSync(fakePdfPath);
    }
  });

  it('blocks path traversal outside uploads directory', () => {
    assert.equal(resolveUploadPath('../../etc/passwd'), null);
    assert.equal(resolveUploadPath('..\\..\\Windows\\win.ini'), null);
    assert.equal(resolveUploadPath('backend/src/server.js'), null);
    assert.ok(resolveUploadPath('uploads/books/sample-neural-systems.pdf')?.endsWith('sample-neural-systems.pdf'));
  });

  it('counts PDF pages and slices preview PDFs securely using pdf-lib', async () => {
    const samplePdf = path.join(ROOT_DIR, 'uploads', 'books', 'sample-neural-systems.pdf');
    assert.equal(fs.existsSync(samplePdf), true, 'Sample PDF should exist');

    const totalPages = await getPdfPageCount(samplePdf);
    assert.equal(totalPages, 12);

    const previewPath = await getOrCreatePreviewPdf(99999, samplePdf, 3);
    try {
      const previewPages = await getPdfPageCount(previewPath);
      assert.equal(previewPages, 3);
    } finally {
      if (previewPath !== samplePdf && fs.existsSync(previewPath)) {
        fs.unlinkSync(previewPath);
      }
    }
  });

  it('computes effective INR pricing and paise accurately', () => {
    assert.equal(getEffectivePriceInr({ price_inr: 499, discount_price_inr: 349, is_free: 0 }), 349);
    assert.equal(getEffectivePriceInr({ price_inr: 499, discount_price_inr: null, is_free: 1 }), 0);
    assert.equal(toPaise(349), 34900);
    assert.equal(toPaise(199.99), 19999);
  });
});

describe('BOOKORA HTTP Security, RBAC & Static Protection Tests', () => {
  let server;
  let baseUrl;

  before(async () => {
    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('blocks unauthenticated access to admin routes', async () => {
    const res = await fetch(`${baseUrl}/api/admin/dashboard`);
    assert.equal(res.status, 401);
  });

  it('blocks customer JWT tokens from accessing admin routes', async () => {
    const customerToken = signCustomerToken({ id: 999, email: 'customer@example.com' });
    const res = await fetch(`${baseUrl}/api/admin/books`, {
      headers: { Authorization: `Bearer ${customerToken}` },
    });
    assert.equal(res.status, 401);
    const body = await res.json();
    assert.equal(body.code, 'INVALID_ADMIN_TOKEN');
  });

  it('blocks unauthenticated PDF reading and downloading', async () => {
    const readRes = await fetch(`${baseUrl}/api/books/1/read`);
    assert.equal(readRes.status, 401);

    const dlRes = await fetch(`${baseUrl}/api/books/1/download`);
    assert.equal(dlRes.status, 401);
  });

  it('never exposes private /uploads/books/*.pdf files via static HTTP', async () => {
    const res = await fetch(`${baseUrl}/uploads/books/sample-neural-systems.pdf`);
    assert.equal(res.status, 404);
  });

  it('serves public covers and PWA manifest & service worker', async () => {
    const manifestRes = await fetch(`${baseUrl}/manifest.webmanifest`);
    assert.equal(manifestRes.status, 200);
    const manifest = await manifestRes.json();
    assert.equal(manifest.short_name, 'E-BOOKS');

    const swRes = await fetch(`${baseUrl}/sw.js`);
    assert.equal(swRes.status, 200);

    const coverRes = await fetch(`${baseUrl}/uploads/covers/sample-neural-systems.svg`);
    assert.equal(coverRes.status, 200);
  });

  it('resolves local and Cloudflare R2 asset paths safely', () => {
    assert.equal(isR2Path('r2:books/abc.pdf'), true);
    assert.equal(isR2Path('uploads/books/abc.pdf'), false);
    assert.equal(toR2Key('r2:covers/cover.png'), 'covers/cover.png');
    assert.equal(resolveCoverUrl(42, 'uploads/covers/sample.svg'), '/uploads/covers/sample.svg');
    assert.ok(resolveCoverUrl(42, 'r2:covers/abc.png').includes('42/cover') || resolveCoverUrl(42, 'r2:covers/abc.png').includes('covers/abc.png'));
  });

  it('rejects Razorpay webhooks with invalid signature', async () => {
    const res = await fetch(`${baseUrl}/api/payments/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': 'invalid_signature',
      },
      body: JSON.stringify({ event: 'payment.captured' }),
    });
    assert.equal(res.status, 400);
  });
});
