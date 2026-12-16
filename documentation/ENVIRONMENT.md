# BOOKORA Environment Variables Guide

Copy `.env.example` to `.env` in the `BOOKORA/` root directory before running the application.

| Variable | Description | Example / Default |
|---|---|---|
| `NODE_ENV` | Runtime mode (`development` or `production`) | `development` |
| `PORT` | Express API & production server port | `5000` |
| `FRONTEND_URL` | Allowed CORS origin & reset email link base URL | `http://localhost:5173` |
| `BACKEND_URL` | Backend base URL | `http://localhost:5000` |
| `DB_HOST` | MySQL/MariaDB host | `127.0.0.1` |
| `DB_PORT` | MySQL/MariaDB port | `3306` |
| `DB_NAME` | Database name (`bookora_db` or `bookora`) | `bookora_db` |
| `DB_USER` | Database username (`bookora` or `root`) | `bookora` |
| `DB_PASSWORD` | Database password | *(set locally)* |
| `JWT_SECRET` | Customer JWT signing secret (min 32 random chars) | *(generate hex)* |
| `JWT_ADMIN_SECRET` | Separate Admin JWT signing secret (must differ from `JWT_SECRET`) | *(generate hex)* |
| `ADMIN_NAME` | Initial admin display name (used by `npm run db:init`) | `BOOKORA Super Admin` |
| `ADMIN_EMAIL` | Initial admin login email | `admin@bookora.in` |
| `ADMIN_PASSWORD` | Initial admin login password (change immediately in prod) | *(set strong password)* |
| `RAZORPAY_MODE` | Active payment mode: `test` or `live` | `test` |
| `RAZORPAY_TEST_KEY_ID` | Razorpay Test Key ID (`rzp_test_...`) | *(from Razorpay Test Dashboard)* |
| `RAZORPAY_TEST_KEY_SECRET` | Razorpay Test Key Secret (NEVER expose to frontend) | *(from Razorpay Test Dashboard)* |
| `RAZORPAY_TEST_WEBHOOK_SECRET` | Razorpay Test Webhook signing secret | *(from Razorpay Webhooks)* |
| `RAZORPAY_LIVE_KEY_ID` | Fresh Razorpay Live Key ID (`rzp_live_...`) | *(leave empty until live)* |
| `RAZORPAY_LIVE_KEY_SECRET` | Fresh Razorpay Live Key Secret | *(leave empty until live)* |
| `RAZORPAY_LIVE_WEBHOOK_SECRET` | Fresh Razorpay Live Webhook Secret | *(leave empty until live)* |
| `MAX_PDF_SIZE_MB` | Maximum uploaded PDF size in MB | `50` |
| `MAX_COVER_SIZE_MB` | Maximum uploaded cover image size in MB | `5` |
| `SMTP_HOST` / `SMTP_USER` / `SMTP_PASS` | Optional SMTP email credentials for forgot-password emails | *(optional)* |
