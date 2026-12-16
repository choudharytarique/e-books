# BOOKORA — Discover. Read. Grow.

A full-stack, production-ready digital eBook store for India (INR `₹`) built with React, Vite, Tailwind CSS, PDF.js, Node.js, Express, MySQL/MariaDB, Razorpay, and Installable PWA support for Android Chrome and desktop browsers.

---

## Project Structure

```text
BOOKORA/
  frontend/           # React + Vite + Tailwind CSS + PDF.js customer app & admin dashboard
  backend/            # Node.js + Express REST API + Razorpay + PDF range streaming
  database/           # MySQL 8.0 / MariaDB 12.3 schema, seed data, init & migration scripts
  uploads/
    covers/           # Public book cover images (served safely)
    books/            # Private uploaded eBook PDFs (NEVER publicly exposed)
  public/             # PWA manifest, Service Worker, and app icons
  documentation/      # API, Environment, Razorpay, Testing, and Termux guides
  scripts/            # Setup scripts, asset generators, admin CLI
  .env.example        # Environment configuration template
  README.md
```

---

## Quick Start (Windows PowerShell)

```powershell
# 1. Enter project directory
cd BOOKORA

# 2. Copy environment template and configure DB_PASSWORD, JWT secrets & Razorpay TEST keys
Copy-Item .env.example .env
notepad .env

# 3. Install all dependencies (root, backend, frontend)
npm run install:all

# 4. Initialize database, seed sample catalog + PDFs/covers, and create admin user
npm run db:init

# 5. Run development servers (Backend :5000 + Frontend :5173)
npm run dev
```

For production mode on Windows:
```powershell
npm run build
npm start
```
Then open `http://localhost:5000` (customer storefront) or `http://localhost:5000/admin/login` (admin dashboard).

---

## Quick Start (Android Termux)

```bash
pkg update && pkg upgrade -y
pkg install -y nodejs mariadb
mariadbd-safe -u $(whoami) &
sleep 3
mariadb -u root -e "CREATE DATABASE IF NOT EXISTS bookora_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; CREATE USER IF NOT EXISTS 'bookora'@'127.0.0.1' IDENTIFIED BY 'YourStrongPassword'; GRANT ALL PRIVILEGES ON bookora_db.* TO 'bookora'@'127.0.0.1'; FLUSH PRIVILEGES;"

cd BOOKORA
cp .env.example .env
# Update DB_PASSWORD and Razorpay test keys in .env
npm run install:all
npm run db:init
npm run build
npm start
```

---

## Where to Enter Credentials

Open `BOOKORA/.env`:
1. **Database**: Set `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`.
2. **JWT Secrets**: Generate strong random hex strings for `JWT_SECRET` and `JWT_ADMIN_SECRET`.
3. **Initial Admin Account**: Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` before running `npm run db:init` (or run `npm run admin:create`).
4. **Razorpay Test Credentials**:
   - `RAZORPAY_MODE=test`
   - `RAZORPAY_TEST_KEY_ID=rzp_test_...`
   - `RAZORPAY_TEST_KEY_SECRET=...`
   - `RAZORPAY_TEST_WEBHOOK_SECRET=...`
   See [documentation/RAZORPAY_SETUP.md](documentation/RAZORPAY_SETUP.md) for full details.

---

## Running Automated Tests

```powershell
npm test
```

See [documentation/TESTING_CHECKLIST.md](documentation/TESTING_CHECKLIST.md) for the complete 20-point verification checklist.
