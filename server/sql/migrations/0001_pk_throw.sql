-- PK matches + throw effects + realtime tickets.
-- Safe to apply to existing databases: every statement is IF NOT EXISTS.

CREATE TABLE IF NOT EXISTS pk_matches (
  id TEXT PRIMARY KEY,
  creator_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('inviting', 'planning', 'waiting', 'active', 'finished', 'declined', 'cancelled')),
  result TEXT,
  created_at TEXT NOT NULL,
  started_at TEXT,
  finished_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_pk_matches_creator ON pk_matches (creator_id, created_at);

CREATE TABLE IF NOT EXISTS pk_participants (
  match_id TEXT NOT NULL REFERENCES pk_matches (id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('creator', 'opponent')),
  status TEXT NOT NULL CHECK (status IN ('inviting', 'invited', 'planning', 'ready', 'active', 'finished', 'declined', 'cancelled')),
  -- Gender snapshot used for rank-table scoring, captured when the match is created.
  gender TEXT CHECK (gender IS NULL OR gender IN ('male', 'female', 'other')),
  ready_at TEXT,
  finished_at TEXT,
  session_id TEXT,
  PRIMARY KEY (match_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_pk_participants_user ON pk_participants (user_id);

CREATE TABLE IF NOT EXISTS pk_exercise_proposals (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES pk_matches (id) ON DELETE CASCADE,
  exercise_id TEXT NOT NULL REFERENCES exercises (id) ON DELETE CASCADE,
  proposed_by TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TEXT NOT NULL,
  responded_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_pk_proposals_match ON pk_exercise_proposals (match_id, created_at);

CREATE TABLE IF NOT EXISTS throws (
  id TEXT PRIMARY KEY,
  from_user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  to_user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  from_name TEXT,
  type TEXT NOT NULL CHECK (type IN ('egg', 'tomato', 'rose', 'cabbage')),
  count INTEGER NOT NULL CHECK (count BETWEEN 1 AND 10),
  source TEXT,
  match_id TEXT,
  created_at TEXT NOT NULL,
  played_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_throws_inbox ON throws (to_user_id, played_at, created_at);
CREATE INDEX IF NOT EXISTS idx_throws_daily_limit ON throws (from_user_id, to_user_id, created_at);

CREATE TABLE IF NOT EXISTS realtime_tickets (
  id TEXT PRIMARY KEY,
  ticket TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  room TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_realtime_tickets_expiry ON realtime_tickets (expires_at);
