-- Public app and game reviews. Submissions require admin approval before
-- affecting the public rating or appearing in the comments list.
CREATE TABLE IF NOT EXISTS app_reviews (
  id TEXT PRIMARY KEY,
  app_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','approved','rejected')),
  reviewer_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (app_id) REFERENCES apps(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_app_reviews_public
  ON app_reviews(app_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_app_reviews_rate_limit
  ON app_reviews(app_id, reviewer_hash, created_at DESC);
