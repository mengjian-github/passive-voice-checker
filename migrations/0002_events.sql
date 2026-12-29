-- The kit's aggregate events, stored with no session or attempt identifiers.
CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT NOT NULL,
  props TEXT NOT NULL,
  created_at TEXT NOT NULL
);
