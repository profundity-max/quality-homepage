CREATE TABLE IF NOT EXISTS learning_center_events (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('learning-center', 'application-center', 'course-open', 'course-complete', 'application-launch')),
  target text NOT NULL,
  title text NOT NULL,
  version text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS learning_center_events_time_idx ON learning_center_events (occurred_at);
CREATE INDEX IF NOT EXISTS learning_center_events_user_idx ON learning_center_events (user_id);
CREATE UNIQUE INDEX IF NOT EXISTS learning_center_course_completion_idx
  ON learning_center_events (user_id, target, version) WHERE kind = 'course-complete';

INSERT INTO learning_stats_config (key, started_at) VALUES ('center_activity_started_at', now()) ON CONFLICT (key) DO NOTHING;

INSERT INTO schema_migrations (name) VALUES ('0021_center_activity.sql') ON CONFLICT (name) DO NOTHING;
