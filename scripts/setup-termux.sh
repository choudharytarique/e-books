#!/usr/bin/env bash
set -euo pipefail

echo "=== BOOKORA Setup (Android Termux / Linux) ==="

if [ ! -f ".env" ]; then
  cp .env.example .env
  echo "Created .env from .env.example. Edit .env to set DB_PASSWORD and Razorpay TEST keys."
fi

npm run install:all
node scripts/generate-pwa-icons.js
node scripts/generate-sample-assets.js
npm run build

echo ""
echo "Setup complete!"
echo "1. Ensure MariaDB is running and .env has your DB credentials."
echo "2. Run: npm run db:init"
echo "3. Run: npm start"
