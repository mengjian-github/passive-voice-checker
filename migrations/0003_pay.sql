-- Site's own pay fulfillment tables (also created defensively at runtime).
CREATE TABLE IF NOT EXISTS shipsite_pay_orders (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  mode TEXT NOT NULL,
  user_sub TEXT,
  user_email TEXT,
  tier TEXT,
  price_id TEXT,
  amount_usd REAL,
  currency TEXT,
  status TEXT NOT NULL,
  stripe_subscription_id TEXT,
  checkout_session_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS shipsite_entitlements (
  id TEXT PRIMARY KEY,
  subject TEXT NOT NULL,
  user_sub TEXT NOT NULL,
  order_id TEXT NOT NULL,
  plan TEXT NOT NULL,
  provider TEXT NOT NULL,
  mode TEXT NOT NULL,
  status TEXT NOT NULL,
  period_start TEXT,
  period_end TEXT,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS shipsite_processed_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  order_id TEXT,
  processed_at_ms INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_entitlements_subject ON shipsite_entitlements (subject, mode, status);
