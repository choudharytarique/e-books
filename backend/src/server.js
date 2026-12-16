import { createApp } from './app.js';
import { closePool, testDatabaseConnection } from './config/db.js';
import { env, getActiveRazorpayConfig } from './config/env.js';

const app = createApp();

async function start() {
  try {
    const db = await testDatabaseConnection();
    console.log(`[E-BOOKS] Connected to database (${db?.version || 'MySQL/MariaDB'})`);
  } catch (err) {
    console.warn(`[E-BOOKS] Warning: Could not connect to database on startup: ${err.message}`);
    console.warn('[E-BOOKS] Ensure DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD in .env are valid and run "npm run db:init".');
  }

  const rzp = getActiveRazorpayConfig();
  console.log(`[E-BOOKS] Razorpay mode: ${rzp.mode.toUpperCase()} (${rzp.isConfigured ? 'configured' : 'credentials pending'})`);

  const server = app.listen(env.port, '0.0.0.0', () => {
    console.log(`[E-BOOKS] Server running at http://localhost:${env.port} (${env.nodeEnv})`);
  });

  const shutdown = async () => {
    console.log('\n[E-BOOKS] Shutting down gracefully...');
    server.close(async () => {
      await closePool();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start();
