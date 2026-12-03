-- Points, shop inventory, and the once-a-day earning counters.
-- Safe to apply to existing databases: every statement is IF NOT EXISTS.

CREATE TABLE IF NOT EXISTS point_accounts (
  user_id TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  balance INTEGER NOT NULL DEFAULT 0,
  last_visit_on TEXT,
  last_session_on TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS point_events (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  amount INTEGER NOT NULL,
  reason TEXT NOT NULL,
  detail TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_point_events_user ON point_events (user_id, created_at);

CREATE TABLE IF NOT EXISTS user_throw_items (
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0),
  PRIMARY KEY (user_id, type)
);
