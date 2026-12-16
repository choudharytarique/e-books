-- Migration 002: Safe non-destructive customer-facing rebrand from BOOKORA to E-BOOKS
-- Preserves all users, admins, books, orders, payments, purchases, and reading progress.

UPDATE settings
SET setting_value = 'E-BOOKS'
WHERE setting_key = 'store_name' AND setting_value = 'BOOKORA';

UPDATE settings
SET setting_value = 'support@ebooks-store.in'
WHERE setting_key = 'support_email' AND setting_value = 'support@bookora.in';

UPDATE coupons
SET description = REPLACE(description, 'BOOKORA', 'E-BOOKS')
WHERE description LIKE '%BOOKORA%';

UPDATE books
SET publisher = REPLACE(publisher, 'BOOKORA', 'E-BOOKS')
WHERE publisher LIKE '%BOOKORA%';

UPDATE books
SET description = REPLACE(description, 'BOOKORA', 'E-BOOKS')
WHERE description LIKE '%BOOKORA%';

UPDATE authors
SET bio = REPLACE(bio, 'BOOKORA', 'E-BOOKS')
WHERE bio LIKE '%BOOKORA%';

INSERT IGNORE INTO schema_migrations (version, description)
VALUES ('002_rebrand_ebooks', 'Safe non-destructive brand rename to E-BOOKS');
