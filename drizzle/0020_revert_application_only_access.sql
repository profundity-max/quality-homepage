ALTER TABLE users
  DROP COLUMN IF EXISTS app_only_access;
INSERT INTO schema_migrations (name) VALUES ('0020_revert_application_only_access.sql') ON CONFLICT (name) DO NOTHING;
