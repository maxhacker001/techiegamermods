-- Publish existing waiting reviews and add one owner reply to each review.
ALTER TABLE app_reviews ADD COLUMN reply_text TEXT;
ALTER TABLE app_reviews ADD COLUMN reply_at TEXT;

UPDATE app_reviews
SET status = 'approved'
WHERE status = 'pending';
