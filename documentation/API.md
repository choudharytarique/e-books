# BOOKORA REST API Documentation

Base URL: `/api`

## Health & Settings
- `GET /api/health` — Returns service and database connectivity status.
- `GET /api/settings/public` — Returns public store settings, currency (`INR` / `₹`), and active Razorpay mode (`test` or `live`) without exposing secret keys.

## Customer Authentication
- `POST /api/auth/register` — `{ name, email, password, phone? }`
- `POST /api/auth/login` — `{ email, password }` -> `{ token, user }`
- `POST /api/auth/logout`
- `POST /api/auth/forgot-password` — `{ email }`
- `POST /api/auth/reset-password` — `{ token, password }`
- `GET /api/auth/me` *(Bearer Customer Token)*
- `PUT /api/auth/profile` *(Bearer Customer Token)*
- `PUT /api/auth/password` *(Bearer Customer Token)*

## Catalog, Reading & Downloads
- `GET /api/books/home` — Featured, trending, bestsellers, recent, offers, recommended, categories, authors, active coupons, recently viewed.
- `GET /api/books` — Query params: `q`, `category`, `author`, `price` (`free|under199|200to499|500plus`), `minPrice`, `maxPrice`, `sort` (`popular|newest|price_asc|price_desc|rating`), `page`, `limit`.
- `GET /api/books/categories`
- `GET /api/books/authors`
- `GET /api/books/:slugOrId` — Full book details, reviews, ownership & wishlist flags.
- `POST /api/books/:id/reviews` *(Bearer Customer Token)* — `{ rating, title?, comment }`
- `GET /api/books/:id/preview` — Streams first `preview_pages_count` pages (sliced via `pdf-lib`) for unpurchased paid books, or full PDF if free/owned. Supports HTTP `Range`.
- `GET /api/books/:id/read` *(Bearer Customer Token)* — Streams full PDF with HTTP `Range` support only if purchased or `is_free = 1`.
- `GET /api/books/:id/download` *(Bearer Customer Token)* — Logs download and streams full PDF as attachment only if purchased or `is_free = 1`.

## Library, Wishlist & Orders
- `GET /api/library` *(Bearer Customer Token)* — Returns `library`, `downloaded`, and `recentlyOpened`.
- `PUT /api/library/:bookId/progress` *(Bearer Customer Token)* — `{ currentPage, totalPages }`
- `GET /api/library/:bookId/progress` *(Bearer Customer Token)*
- `GET /api/wishlist` *(Bearer Customer Token)*
- `POST /api/wishlist/:bookId` *(Bearer Customer Token)* — Toggles wishlist item.
- `DELETE /api/wishlist/:bookId` *(Bearer Customer Token)*
- `GET /api/orders/my` *(Bearer Customer Token)*

## Razorpay Payments
- `POST /api/payments/validate-coupon` *(Bearer Customer Token)* — `{ bookId, couponCode }`
- `POST /api/payments/create-order` *(Bearer Customer Token)* — `{ bookId, couponCode? }` -> Creates Razorpay order server-side.
- `POST /api/payments/claim-free` *(Bearer Customer Token)* — `{ bookId, couponCode? }` -> Unlocks ₹0/free eBooks.
- `POST /api/payments/verify` *(Bearer Customer Token)* — `{ razorpay_order_id, razorpay_payment_id, razorpay_signature }` -> Timing-safe HMAC verification + Razorpay API check + transactional fulfillment.
- `POST /api/payments/failure` *(Bearer Customer Token)* — Records failed/cancelled payment attempts.
- `POST /api/payments/webhook` — Raw JSON body verified with `x-razorpay-signature` (`payment.captured`, `order.paid`, `payment.failed`).

## Admin Dashboard (Separate Admin Token)
- `POST /api/admin/auth/login`
- `GET /api/admin/auth/me`
- `PUT /api/admin/auth/profile`
- `GET /api/admin/dashboard`
- `GET /api/admin/books`
- `POST /api/admin/books` (`multipart/form-data`: `pdf`, `cover`, metadata fields)
- `PUT /api/admin/books/:id` (`multipart/form-data`)
- `PATCH /api/admin/books/:id/publish`
- `DELETE /api/admin/books/:id`
- `GET /api/admin/books/:id/preview`
- `GET/POST/PUT/DELETE /api/admin/categories`
- `GET/POST/PUT/DELETE /api/admin/authors`
- `GET /api/admin/orders`
- `GET /api/admin/customers`, `GET /api/admin/customers/:id/purchases`, `PATCH /api/admin/customers/:id/status`
- `GET/POST/DELETE /api/admin/coupons`
- `GET/PUT /api/admin/settings`
