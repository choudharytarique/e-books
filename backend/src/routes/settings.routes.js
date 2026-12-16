import { Router } from 'express';
import { query } from '../config/db.js';
import { getActiveRazorpayConfig } from '../config/env.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();

router.get(
  '/public',
  asyncHandler(async (_req, res) => {
    const rows = await query('SELECT setting_key, setting_value FROM settings WHERE is_public = 1');
    const settings = {};
    for (const row of rows) {
      settings[row.setting_key] = row.setting_value;
    }
    const rzp = getActiveRazorpayConfig();
    res.json({
      success: true,
      data: {
        settings,
        payment: {
          mode: rzp.mode,
          configured: rzp.isConfigured,
          currency: settings.currency_code || 'INR',
          currencySymbol: settings.currency_symbol || '₹',
        },
      },
    });
  })
);

export default router;
