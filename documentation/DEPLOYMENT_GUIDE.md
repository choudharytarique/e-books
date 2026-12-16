# E-BOOKS Free-Tier Production Deployment Guide

**Architecture (₹0 / $0 Monthly Hosting Cost):**
- **Frontend:** Render Free Static Site (`ebooks-web`)
- **Backend API:** Render Free Web Service (`ebooks-api`)
- **Database:** TiDB Cloud Starter (Free Serverless MySQL 8.0-compatible, TLS port `4000`)
- **Permanent File Storage:** Cloudflare R2 (Free tier: 10 GB storage, zero egress fees)
- **Payments:** Razorpay (Test Mode initially; switch to Live Mode only with explicit approval)

---

## Step 1: Back Up Your Local Database First
```powershell
cd "C:\Users\toheed chaudry\.gemini\antigravity\scratch\BOOKORA"
npm run db:backup
```
Your SQL backup is saved safely in `database/backups/` (gitignored).

---

## Step 2: Provision TiDB Cloud Starter (Free MySQL Database)
1. Create a free cluster at [tidbcloud.com](https://tidbcloud.com/) (**TiDB Cloud Starter** — $0/month).
2. Copy the connection parameters (`DB_HOST`, `DB_PORT=4000`, `DB_USER`, `DB_PASSWORD`).
3. Set `DB_SSL=true` and `DB_SSL_REJECT_UNAUTHORIZED=true`.
4. Either import your backup SQL into `bookora_store` or run `npm run db:init` & `npm run db:migrate` against the TiDB host.

---

## Step 3: Provision Cloudflare R2 (Permanent PDF & Cover Storage)
1. In Cloudflare Dashboard -> **R2 Object Storage**, create a private bucket (e.g. `ebooks-storage`).
2. Under **Manage R2 API Tokens**, create an API token with **Object Read & Write** permissions on `ebooks-storage`.
3. Copy `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`.
4. Migrate existing local PDFs and covers safely to R2:
   ```powershell
   npm run r2:migrate
   ```

---

## Step 4: Push to GitHub & Deploy via `render.yaml`
1. Push your repository to GitHub (`main` branch — `.env` and `uploads/` are gitignored so no secrets leak).
2. In Render Dashboard -> **Blueprints** -> **New Blueprint Instance**, select your GitHub repository.
3. Render automatically reads `render.yaml` and creates:
   - `ebooks-api` (Web Service, `healthCheckPath: /api/health`)
   - `ebooks-web` (Static Site, `dist`, SPA rewrite `/* -> /index.html`, linked `VITE_API_URL`)
4. Enter your secret environment variables (`DB_*`, `R2_*`, `RAZORPAY_TEST_*`, `FRONTEND_URL`) in Render Dashboard.
5. Configure Razorpay Webhook URL as `https://<your-ebooks-api>.onrender.com/api/payments/webhook`.

---

## Free-Tier Limitations to Know
- **Render Free Web Service** spins down after 15 minutes of inactivity (first request after idle takes ~30–50s cold start; Render Free Static Site has no cold start).
- **Render Ephemeral Disk** resets on every redeploy — this is why **Cloudflare R2** is used for all permanent PDFs and cover images.
- **TiDB Cloud Starter** free tier includes 5 GiB storage and monthly Request Units quota suitable for small/medium catalogs.
- **Cloudflare R2** free tier includes 10 GB/month storage, 1M Class A ops, 10M Class B ops, and zero egress fees.
