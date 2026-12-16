-- ============================================================================
-- E-BOOKS Digital eBook Store - Idempotent Seed Data
-- ============================================================================

INSERT INTO settings (setting_key, setting_value, setting_group, is_public) VALUES
  ('store_name', 'E-BOOKS', 'store', 1),
  ('store_tagline', 'Discover. Read. Grow.', 'store', 1),
  ('support_email', 'support@bookora.in', 'store', 1),
  ('support_phone', '+91 98765 43210', 'store', 1),
  ('currency_code', 'INR', 'currency', 1),
  ('currency_symbol', '₹', 'currency', 1),
  ('default_preview_pages', '5', 'website', 1),
  ('maintenance_mode', 'false', 'website', 1),
  ('hero_banner_badge', 'India''s Futuristic Digital Library', 'website', 1),
  ('max_pdf_size_mb', '50', 'uploads', 0),
  ('max_cover_size_mb', '5', 'uploads', 0)
ON DUPLICATE KEY UPDATE
  setting_value = VALUES(setting_value);

INSERT INTO categories (name, slug, description, icon, sort_order, is_active) VALUES
  ('Technology & AI', 'technology-ai', 'Artificial Intelligence, Software Engineering, Cloud & Systems Architecture', 'Cpu', 1, 1),
  ('Business & Startups', 'business-startups', 'Entrepreneurship, Indian Startups, Product Strategy & Leadership', 'TrendingUp', 2, 1),
  ('Personal Finance', 'personal-finance', 'Wealth Building, Investing in India, Tax Planning & Financial Freedom', 'Wallet', 3, 1),
  ('Self-Growth & Mindset', 'self-growth-mindset', 'Habits, Deep Focus, Productivity & Peak Mental Performance', 'Sparkles', 4, 1),
  ('Sci-Fi & Cyberpunk', 'sci-fi-cyberpunk', 'Futuristic Worlds, Space Operas & Speculative Fiction', 'Rocket', 5, 1),
  ('Design & Creativity', 'design-creativity', 'UI/UX Systems, Visual Storytelling & Digital Craft', 'Palette', 6, 1)
ON DUPLICATE KEY UPDATE
  description = VALUES(description);

INSERT INTO authors (name, slug, bio, is_featured) VALUES
  ('Aarav Mehta', 'aarav-mehta', 'Principal Systems Architect and author of bestselling engineering handbooks across India.', 1),
  ('Diya Deshmukh', 'diya-deshmukh', 'Product strategist, startup mentor, and writer focused on resilient digital businesses.', 1),
  ('Rohan Kulkarni', 'rohan-kulkarni', 'SEBI-registered educator & personal finance researcher simplifying wealth creation in India.', 1),
  ('Ananya Iyer', 'ananya-iyer', 'Speculative fiction novelist crafting neon-soaked near-future stories set in Mumbai and Bengaluru.', 1),
  ('Vikramaditya Sen', 'vikramaditya-sen', 'Design director specializing in spatial interfaces, motion typography, and mobile-first systems.', 1)
ON DUPLICATE KEY UPDATE
  bio = VALUES(bio);

INSERT INTO coupons (code, description, discount_type, discount_value, min_order_paise, max_discount_paise, usage_limit, is_active) VALUES
  ('WELCOME20', '20% OFF on your first E-BOOKS eBook purchase', 'percent', 20.00, 19900, 15000, 1000, 1),
  ('READ50', 'Flat ₹50 OFF on orders ₹299 and above', 'flat', 50.00, 29900, 5000, 500, 1)
ON DUPLICATE KEY UPDATE
  description = VALUES(description);

-- Sample Published eBooks (Assets created by scripts/generate-sample-assets.js)
INSERT INTO books (
  title, slug, subtitle, description, author_id, category_id,
  price_inr, discount_price_inr, is_free, pages_count, language, isbn, publisher, published_year,
  cover_path, pdf_path, file_size_bytes, preview_pages_count,
  is_published, is_featured, is_trending, is_bestseller, avg_rating, ratings_count, sales_count, views_count
)
SELECT
  'Neural Systems Architecture',
  'neural-systems-architecture',
  'Designing Resilient AI-First Platforms at Scale',
  'A practical engineering deep-dive into distributed inference pipelines, vector retrieval engines, low-latency streaming APIs, and production observability. Written for modern Indian engineering teams building global AI products.',
  (SELECT id FROM authors WHERE slug = 'aarav-mehta' LIMIT 1),
  (SELECT id FROM categories WHERE slug = 'technology-ai' LIMIT 1),
  499.00, 349.00, 0, 12, 'English', '978-93-90001-01-1', 'E-BOOKS Digital Press', 2026,
  'uploads/covers/sample-neural-systems.svg', 'uploads/books/sample-neural-systems.pdf', 18500, 3,
  1, 1, 1, 1, 4.90, 42, 318, 1420
WHERE NOT EXISTS (SELECT 1 FROM books WHERE slug = 'neural-systems-architecture');

INSERT INTO books (
  title, slug, subtitle, description, author_id, category_id,
  price_inr, discount_price_inr, is_free, pages_count, language, isbn, publisher, published_year,
  cover_path, pdf_path, file_size_bytes, preview_pages_count,
  is_published, is_featured, is_trending, is_bestseller, avg_rating, ratings_count, sales_count, views_count
)
SELECT
  'Rupee Compounding Blueprint',
  'rupee-compounding-blueprint',
  'Systematic Wealth Creation for Modern India',
  'Master index investing, asset allocation, emergency liquidity buffers, and tax-efficient compounding tailored for salaried professionals and founders in India.',
  (SELECT id FROM authors WHERE slug = 'rohan-kulkarni' LIMIT 1),
  (SELECT id FROM categories WHERE slug = 'personal-finance' LIMIT 1),
  399.00, 249.00, 0, 10, 'English', '978-93-90001-02-8', 'E-BOOKS Digital Press', 2026,
  'uploads/covers/sample-rupee-blueprint.svg', 'uploads/books/sample-rupee-blueprint.pdf', 16200, 3,
  1, 1, 1, 1, 4.80, 67, 512, 2110
WHERE NOT EXISTS (SELECT 1 FROM books WHERE slug = 'rupee-compounding-blueprint');

INSERT INTO books (
  title, slug, subtitle, description, author_id, category_id,
  price_inr, discount_price_inr, is_free, pages_count, language, isbn, publisher, published_year,
  cover_path, pdf_path, file_size_bytes, preview_pages_count,
  is_published, is_featured, is_trending, is_bestseller, avg_rating, ratings_count, sales_count, views_count
)
SELECT
  'Neon Monsoon: Bengaluru 2099',
  'neon-monsoon-bengaluru-2099',
  'A Cyberpunk Mystery Across Orbiting Arcologies',
  'When an encrypted neural archive vanishes during the monsoon blackout of 2099, archivist Tara Rao navigates quantum data vaults and sky-rail syndicates to uncover the truth.',
  (SELECT id FROM authors WHERE slug = 'ananya-iyer' LIMIT 1),
  (SELECT id FROM categories WHERE slug = 'sci-fi-cyberpunk' LIMIT 1),
  299.00, 199.00, 0, 10, 'English', '978-93-90001-03-5', 'E-BOOKS Speculative', 2026,
  'uploads/covers/sample-neon-monsoon.svg', 'uploads/books/sample-neon-monsoon.pdf', 15900, 3,
  1, 1, 1, 0, 4.75, 29, 194, 980
WHERE NOT EXISTS (SELECT 1 FROM books WHERE slug = 'neon-monsoon-bengaluru-2099');

INSERT INTO books (
  title, slug, subtitle, description, author_id, category_id,
  price_inr, discount_price_inr, is_free, pages_count, language, isbn, publisher, published_year,
  cover_path, pdf_path, file_size_bytes, preview_pages_count,
  is_published, is_featured, is_trending, is_bestseller, avg_rating, ratings_count, sales_count, views_count
)
SELECT
  'Zero to Category Leader',
  'zero-to-category-leader',
  'Playbooks for Product-Led Growth in Emerging Markets',
  'From initial user interviews in Tier-2 cities to pricing in INR, retention loops, and unit economics that scale cleanly.',
  (SELECT id FROM authors WHERE slug = 'diya-deshmukh' LIMIT 1),
  (SELECT id FROM categories WHERE slug = 'business-startups' LIMIT 1),
  449.00, 329.00, 0, 10, 'English', '978-93-90001-04-2', 'E-BOOKS Press', 2025,
  'uploads/covers/sample-category-leader.svg', 'uploads/books/sample-category-leader.pdf', 15800, 3,
  1, 0, 1, 1, 4.70, 35, 240, 1090
WHERE NOT EXISTS (SELECT 1 FROM books WHERE slug = 'zero-to-category-leader');

INSERT INTO books (
  title, slug, subtitle, description, author_id, category_id,
  price_inr, discount_price_inr, is_free, pages_count, language, isbn, publisher, published_year,
  cover_path, pdf_path, file_size_bytes, preview_pages_count,
  is_published, is_featured, is_trending, is_bestseller, avg_rating, ratings_count, sales_count, views_count
)
SELECT
  'Spatial UI Craft',
  'spatial-ui-craft',
  'Designing Tactile Digital Interfaces for Mobile & Glass',
  'A complimentary E-BOOKS starter guide covering typography hierarchies, dark-mode contrast ratios, gesture ergonomics, and 60fps micro-interactions on Android.',
  (SELECT id FROM authors WHERE slug = 'vikramaditya-sen' LIMIT 1),
  (SELECT id FROM categories WHERE slug = 'design-creativity' LIMIT 1),
  0.00, NULL, 1, 8, 'English', '978-93-90001-05-9', 'E-BOOKS Open Editions', 2026,
  'uploads/covers/sample-spatial-ui.svg', 'uploads/books/sample-spatial-ui.pdf', 14200, 8,
  1, 1, 0, 1, 4.95, 84, 620, 2840
WHERE NOT EXISTS (SELECT 1 FROM books WHERE slug = 'spatial-ui-craft');

INSERT INTO books (
  title, slug, subtitle, description, author_id, category_id,
  price_inr, discount_price_inr, is_free, pages_count, language, isbn, publisher, published_year,
  cover_path, pdf_path, file_size_bytes, preview_pages_count,
  is_published, is_featured, is_trending, is_bestseller, avg_rating, ratings_count, sales_count, views_count
)
SELECT
  'Deep Focus Protocol',
  'deep-focus-protocol',
  'Reclaiming Cognitive Bandwidth in an Always-On World',
  'Evidence-backed daily rituals, distraction firewalls, and energy-aligned sprint schedules designed for creators, students, and engineers.',
  (SELECT id FROM authors WHERE slug = 'aarav-mehta' LIMIT 1),
  (SELECT id FROM categories WHERE slug = 'self-growth-mindset' LIMIT 1),
  249.00, 149.00, 0, 8, 'English', '978-93-90001-06-6', 'E-BOOKS Digital Press', 2026,
  'uploads/covers/sample-deep-focus.svg', 'uploads/books/sample-deep-focus.pdf', 14100, 3,
  1, 0, 1, 0, 4.65, 22, 175, 860
WHERE NOT EXISTS (SELECT 1 FROM books WHERE slug = 'deep-focus-protocol');
