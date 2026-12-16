import crypto from 'node:crypto';
import Razorpay from 'razorpay';
import { getActiveRazorpayConfig } from './env.js';

export function createRazorpayClient() {
  const cfg = getActiveRazorpayConfig();
  if (!cfg.isConfigured) {
    return null;
  }
  return new Razorpay({
    key_id: cfg.keyId,
    key_secret: cfg.keySecret,
  });
}

export function verifyRazorpayCheckoutSignature({ razorpayOrderId, razorpayPaymentId, razorpaySignature, secretOverride }) {
  const cfg = getActiveRazorpayConfig();
  const secret = secretOverride || cfg.keySecret;
  if (!secret || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    return false;
  }
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const receivedBuf = Buffer.from(String(razorpaySignature), 'utf8');
  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

export function verifyRazorpayWebhookSignature({ rawBody, signature, secretOverride }) {
  const cfg = getActiveRazorpayConfig();
  const secret = secretOverride || cfg.webhookSecret;
  if (!secret || !rawBody || !signature) {
    return false;
  }
  const expected = crypto
    .createHmac('sha256', secret)
    .update(rawBody)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const receivedBuf = Buffer.from(String(signature), 'utf8');
  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}
