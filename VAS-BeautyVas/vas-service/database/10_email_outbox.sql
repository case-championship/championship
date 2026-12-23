-- Delivery queue is separate from bookings. Apply only after 09_email_verification.sql.
BEGIN;
CREATE TABLE IF NOT EXISTS vas_app.email_outbox (
 id uuid PRIMARY KEY,
 kind text NOT NULL CHECK (kind IN ('verification','appointment')),
 recipient text NOT NULL,
 subject text,
 body text,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 expires_at timestamptz NOT NULL DEFAULT (clock_timestamp() + interval '1 day'),
 next_attempt_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 8),
 sent_at timestamptz,
 failed_at timestamptz,
 last_error text,
 CHECK (NOT (sent_at IS NOT NULL AND failed_at IS NOT NULL)),
 CHECK (sent_at IS NOT NULL OR failed_at IS NOT NULL OR (subject IS NOT NULL AND body IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS email_outbox_due ON vas_app.email_outbox(next_attempt_at,created_at)
 WHERE sent_at IS NULL AND failed_at IS NULL;
COMMIT;
