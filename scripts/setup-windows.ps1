# BOOKORA Windows PowerShell Setup Script
$ErrorActionPreference = "Stop"

Write-Host "=== BOOKORA Setup (Windows PowerShell) ===" -ForegroundColor Cyan

if (-not (Test-Path ".env")) {
    Copy-Item ".env.example" ".env"
    Write-Host "Created .env from .env.example. Please update DB_PASSWORD and Razorpay TEST keys in .env." -ForegroundColor Yellow
}

Write-Host "Installing dependencies..." -ForegroundColor Cyan
npm run install:all

Write-Host "Generating PWA icons & sample eBook assets..." -ForegroundColor Cyan
node scripts/generate-pwa-icons.js
node scripts/generate-sample-assets.js

Write-Host "Building frontend..." -ForegroundColor Cyan
npm run build

Write-Host "`nNext steps:" -ForegroundColor Green
Write-Host "1. Edit .env with your MySQL/MariaDB password and Razorpay Test Keys."
Write-Host "2. Run: npm run db:init"
Write-Host "3. Run: npm run dev (development) or npm start (production)"
