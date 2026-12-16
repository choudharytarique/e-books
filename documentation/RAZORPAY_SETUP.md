# BOOKORA Razorpay Payment Integration Guide

BOOKORA supports isolated **TEST** and **LIVE** Razorpay environments with strict server-side verification.

## 1. Obtaining Fresh Razorpay TEST Mode Keys
1. Log in to your [Razorpay Dashboard](https://dashboard.razorpay.com/).
2. Toggle the environment switch at the top to **Test Mode**.
3. Go to **Account & Settings -> API Keys** and click **Generate Test Key**.
4. Copy `Key ID` (`rzp_test_...`) and `Key Secret` into `BOOKORA/.env`:
   ```env
   RAZORPAY_MODE=test
   RAZORPAY_TEST_KEY_ID=rzp_test_xxxxxxxxxxxx
   RAZORPAY_TEST_KEY_SECRET=xxxxxxxxxxxxxxxxxxxxxxxx
   ```

## 2. Setting Up Razorpay Webhooks
1. In Razorpay Dashboard -> **Account & Settings -> Webhooks**, add a webhook URL:
   - Production: `https://yourdomain.com/api/payments/webhook`
   - Local testing (via ngrok/tunnel): `https://<your-tunnel>/api/payments/webhook`
2. Select events:
   - `payment.captured`
   - `order.paid`
   - `payment.failed`
3. Set a strong **Webhook Secret** and add it to `.env`:
   ```env
   RAZORPAY_TEST_WEBHOOK_SECRET=your_webhook_secret
   ```

## 3. Switching to LIVE Mode
1. Generate **fresh** Live API Keys in Razorpay Live Mode (never reuse previously exposed keys).
2. Populate `RAZORPAY_LIVE_KEY_ID`, `RAZORPAY_LIVE_KEY_SECRET`, and `RAZORPAY_LIVE_WEBHOOK_SECRET` in `.env`.
3. Set `RAZORPAY_MODE=live` and restart the backend server.

## 4. Security Guarantees Implemented
- **Zero Secret Exposure**: Only `keyId` is sent to the browser during checkout; `keySecret` and `webhookSecret` remain strictly on the backend.
- **Server-Side Pricing**: Book price, discounts, and promo coupons are calculated strictly on the backend in INR paise.
- **Timing-Safe HMAC Verification**: Signatures are verified with `crypto.timingSafeEqual` on both `/api/payments/verify` and `/api/payments/webhook` (using `express.raw` bytes).
- **Idempotency & Race Protection**: Orders are locked (`SELECT ... FOR UPDATE`) inside a database transaction, and `purchases` enforces `UNIQUE (user_id, book_id)` so duplicate charges/unlocks cannot occur.
