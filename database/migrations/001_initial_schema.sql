-- Migration 001: Baseline schema verification & migration registration
INSERT IGNORE INTO schema_migrations (version, description)
VALUES ('001_initial_schema', 'Initial BOOKORA 16-table schema');
