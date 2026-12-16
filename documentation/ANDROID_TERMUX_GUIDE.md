# Running BOOKORA on Android Termux

BOOKORA uses pure-JavaScript packages (`mysql2`, `bcryptjs`, `pdf-lib`, `razorpay`, `pdfjs-dist`) so no C++ native compilation is required on Android ARM64.

## 1. Install Prerequisites in Termux
```bash
pkg update && pkg upgrade -y
pkg install -y nodejs mariadb git
```

## 2. Start MariaDB & Create Database User
```bash
mariadbd-safe -u $(whoami) &
sleep 3
mariadb -u root -e "CREATE DATABASE IF NOT EXISTS bookora_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; CREATE USER IF NOT EXISTS 'bookora'@'127.0.0.1' IDENTIFIED BY 'YourStrongPass123'; GRANT ALL PRIVILEGES ON bookora_db.* TO 'bookora'@'127.0.0.1'; FLUSH PRIVILEGES;"
```

## 3. Configure & Run BOOKORA
```bash
cd BOOKORA
cp .env.example .env
# Edit .env with nano/vim (set DB_USER=bookora, DB_PASSWORD, JWT secrets, Razorpay test keys)
npm run install:all
npm run db:init
npm run build
npm start
```

Open `http://localhost:5000` in **Android Chrome** and tap **Install App** to add BOOKORA as a standalone Android PWA!
