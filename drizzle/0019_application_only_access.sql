ALTER TABLE users
  ADD COLUMN IF NOT EXISTS app_only_access boolean NOT NULL DEFAULT false;
INSERT INTO schema_migrations (name) VALUES ('0019_application_only_access.sql') ON CONFLICT (name) DO NOTHING;
