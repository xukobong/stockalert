CREATE TABLE IF NOT EXISTS seed_history (
  name text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);
